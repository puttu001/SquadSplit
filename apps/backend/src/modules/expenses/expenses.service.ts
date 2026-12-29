import { Prisma } from '@prisma/client';
import { prisma } from '../../config/database';
import { AppError } from '../../shared/middleware/error.middleware';
import { emitToGroup } from '../../socket/socket';
import { notificationsService } from '../notifications/notifications.service';
import { computeSplits } from '../splits/splits.utils';
import type { CreateExpenseInput, UpdateExpenseInput, ExpenseFiltersInput } from './expenses.validation';

export class ExpensesService {
  async createExpense(userId: string, input: CreateExpenseInput) {
    const member = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: input.groupId, userId } },
    });
    if (!member) throw new AppError(403, 'Not a member of this group');

    // If paidByUserId is provided and different from the logged-in user, verify they are also a member
    const paidById = input.paidByUserId ?? userId;
    if (paidById !== userId) {
      const payerMember = await prisma.groupMember.findUnique({
        where: { groupId_userId: { groupId: input.groupId, userId: paidById } },
      });
      if (!payerMember) throw new AppError(400, 'Selected payer is not a member of this group');
    }

    const computedSplits = computeSplits(input.amount, input.splitType, input.splits);

    const expense = await prisma.expense.create({
      data: {
        groupId:     input.groupId,
        createdById: userId,
        paidById,
        amount:      input.amount,
        description: input.description,
        notes:       input.notes,
        category:    input.category,
        customTag:   input.customTag,
        date:        input.date,
        isRecurring: input.isRecurring,
        splits:      {
          create: computedSplits.map((s) => ({
            userId:     s.userId,
            amount:     s.amount,
            splitType:  input.splitType,
            percentage: s.percentage,
            shares:     s.shares,
          })),
        },
      },
      include: { createdBy: { select: { id: true, name: true } }, paidBy: { select: { id: true, name: true } }, splits: true },
    });

    emitToGroup(input.groupId, 'expense:created', expense);

    // Notify all group members except the payer (fire and forget)
    Promise.all([
      prisma.groupMember.findMany({
        where:  { groupId: input.groupId, userId: { not: userId } },
        select: { userId: true },
      }),
      prisma.group.findUnique({ where: { id: input.groupId }, select: { name: true } }),
    ]).then(([members, group]) =>
      Promise.all(members.map((m) =>
        notificationsService.create({
          userId: m.userId,
          type:   'EXPENSE_ADDED',
          title:  `New expense in ${group?.name}`,
          body:   `${expense.paidBy.name} added "${input.description}" ₹${input.amount}`,
          data:   { groupId: input.groupId },
        })
      ))
    ).catch(() => {});

    return expense;
  }

  async getAllUserExpenses(userId: string, limit = 100) {
    const memberships = await prisma.groupMember.findMany({
      where:  { userId },
      select: { groupId: true },
    });
    const groupIds = memberships.map((m) => m.groupId);

    return prisma.expense.findMany({
      where:   { groupId: { in: groupIds }, isDeleted: false },
      include: {
        paidBy: { select: { id: true, name: true } },
        group:  { select: { id: true, name: true, imageUrl: true } },
      },
      orderBy: { date: 'desc' },
      take:    limit,
    });
  }

  async getGroupExpenses(groupId: string, userId: string, filters: ExpenseFiltersInput) {
    const member = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });
    if (!member) throw new AppError(403, 'Not a member of this group');

    const where: Prisma.ExpenseWhereInput = {
      groupId,
      isDeleted: false,
      ...(filters.category  && { category: filters.category }),
      ...(filters.memberId  && { splits: { some: { userId: filters.memberId } } }),
      ...(filters.startDate && { date: { gte: filters.startDate } }),
      ...(filters.endDate   && { date: { lte: filters.endDate } }),
      ...(filters.search    && {
        description: { contains: filters.search, mode: 'insensitive' as const },
      }),
    };

    const [expenses, total] = await prisma.$transaction([
      prisma.expense.findMany({
        where,
        include: {
          createdBy: { select: { id: true, name: true } },
          paidBy: { select: { id: true, name: true, avatarUrl: true } },
          splits: { include: { user: { select: { id: true, name: true, avatarUrl: true } } } },
        },
        orderBy: { date: 'desc' },
        skip:  (filters.page - 1) * filters.limit,
        take:  filters.limit,
      }),
      prisma.expense.count({ where }),
    ]);

    return { expenses, total, page: filters.page, limit: filters.limit };
  }

  async getExpenseById(expenseId: string, userId: string) {
    const expense = await prisma.expense.findUnique({
      where:   { id: expenseId },
      include: {
        createdBy: { select: { id: true, name: true } },
        paidBy: { select: { id: true, name: true, avatarUrl: true } },
        splits: { include: { user: { select: { id: true, name: true, avatarUrl: true } } } },
        group:  { select: { id: true, name: true } },
      },
    });
    if (!expense || expense.isDeleted) throw new AppError(404, 'Expense not found');

    const member = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: expense.groupId, userId } },
    });
    if (!member) throw new AppError(403, 'Not a member of this group');

    return expense;
  }

  async updateExpense(expenseId: string, userId: string, input: UpdateExpenseInput) {
    const expense = await this.getExpenseById(expenseId, userId);
    const member = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: expense.groupId, userId } },
      select: { role: true },
    });
    if (expense.createdById !== userId && expense.paidById !== userId && member?.role !== 'ADMIN') {
      throw new AppError(403, 'Only the creator, payer, or a group admin can edit this expense');
    }

    const amount = input.amount ?? Number(expense.amount);
    const splitType = input.splitType ?? expense.splits[0]?.splitType;
    const splitInput = input.splits ?? expense.splits.map((split) => ({
      userId: split.userId,
      amount: Number(split.amount),
      percentage: split.percentage == null ? undefined : Number(split.percentage),
      shares: split.shares ?? undefined,
    }));
    const recalculating = input.amount !== undefined || input.splits !== undefined || input.splitType !== undefined;
    const requestedPayerId = input.paidByUserId ?? expense.paidById;
    if (requestedPayerId !== expense.paidById) {
      const payer = await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: expense.groupId, userId: requestedPayerId } } });
      if (!payer) throw new AppError(400, 'Selected payer is not a member of this group');
    }

    let updated;
    if (recalculating) {
      if (!splitType || splitInput.length === 0) throw new AppError(400, 'Expense has no split details to recalculate');
      let adjustedSplits = splitInput;
      if (input.amount !== undefined && input.splits === undefined && splitType === 'EXACT') {
        adjustedSplits = splitInput.map((split) => ({ ...split, amount: Number(((split.amount! / Number(expense.amount)) * amount).toFixed(2)) }));
        const roundedTotal = adjustedSplits.reduce((sum, split) => sum + (split.amount ?? 0), 0);
        adjustedSplits[0].amount = Number((adjustedSplits[0].amount! + amount - roundedTotal).toFixed(2));
      }
      const memberIds = await prisma.groupMember.findMany({
        where: { groupId: expense.groupId, userId: { in: adjustedSplits.map((split) => split.userId) } },
        select: { userId: true },
      });
      if (memberIds.length !== adjustedSplits.length) throw new AppError(400, 'All split participants must be members of this group');
      const computedSplits = computeSplits(amount, splitType, adjustedSplits);
      const paidState = new Map(expense.splits.map((split) => [split.userId, split.isPaid]));
      updated = await prisma.$transaction(async (tx) => {
        await tx.expense.update({
          where: { id: expenseId },
          data: { amount, paidById: requestedPayerId, description: input.description, notes: input.notes, category: input.category, customTag: input.customTag, date: input.date, isRecurring: input.isRecurring },
        });
        await tx.expenseSplit.deleteMany({ where: { expenseId } });
        await tx.expenseSplit.createMany({ data: computedSplits.map((split) => ({
          expenseId, userId: split.userId, amount: split.amount, splitType,
          percentage: split.percentage, shares: split.shares, isPaid: paidState.get(split.userId) ?? false,
        })) });
        return tx.expense.findUniqueOrThrow({
          where: { id: expenseId },
          include: { createdBy: { select: { id: true, name: true } }, paidBy: { select: { id: true, name: true, avatarUrl: true } }, splits: { include: { user: { select: { id: true, name: true, avatarUrl: true } } } }, group: { select: { id: true, name: true } } },
        });
      });
    } else {
      updated = await prisma.expense.update({
        where: { id: expenseId },
        data: { paidById: requestedPayerId, description: input.description, notes: input.notes, category: input.category, customTag: input.customTag, date: input.date, isRecurring: input.isRecurring },
        include: { createdBy: { select: { id: true, name: true } }, paidBy: { select: { id: true, name: true, avatarUrl: true } }, splits: true },
      });
    }

    emitToGroup(expense.groupId, 'expense:updated', updated);
    const splitUserIds = expense.splits.map((s) => s.userId).filter((id) => id !== userId);
    prisma.user.findUnique({ where: { id: userId }, select: { name: true } }).then((editor) =>
      Promise.all(splitUserIds.map((uid) => notificationsService.create({
        userId: uid, type: 'EXPENSE_EDITED', title: 'Expense updated',
        body: `"${updated.description}" in ${expense.group?.name} was updated by ${editor?.name}`,
        data: { groupId: expense.groupId },
      })))
    ).catch(() => {});
    return updated;
  }

  async deleteExpense(expenseId: string, userId: string) {
    const expense = await this.getExpenseById(expenseId, userId);

    const member = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: expense.groupId, userId } },
    });
    const isAdmin = member?.role === 'ADMIN';
    if (expense.createdById !== userId && expense.paidById !== userId && !isAdmin) {
      throw new AppError(403, 'Insufficient permissions to delete this expense');
    }

    await prisma.expense.update({
      where: { id: expenseId },
      data:  { isDeleted: true, deletedAt: new Date() },
    });

    emitToGroup(expense.groupId, 'expense:deleted', { expenseId });

    // Notify other members involved in the splits (fire and forget)
    const splitUserIds = expense.splits.map((s) => s.userId).filter((id) => id !== userId);
    Promise.all(splitUserIds.map((uid) =>
      notificationsService.create({
        userId: uid,
        type:   'EXPENSE_DELETED',
        title:  'Expense deleted',
        body:   `"${expense.description}" was deleted from ${expense.group?.name}`,
        data:   { groupId: expense.groupId },
      })
    )).catch(() => {});
  }
}

export const expensesService = new ExpensesService();
