import { describe, expect, it } from 'vitest'
import { describeTransaction, signedAmount } from './transactionDisplay'
import type { AccountType, Transaction } from './types'

function make(changes: Partial<Transaction>): Transaction {
  return {
    id: 't1',
    type: 'EXPENSE',
    amount: '25.00',
    date: '2026-11-05',
    notes: null,
    account: { id: 'a1', name: 'Everyday' },
    toAccount: null,
    category: { id: 'c1', name: 'Groceries', emoji: '🛒', group: 'NEEDS' },
    incomeSource: null,
    debt: null,
    ...changes,
  }
}

function transferTo(type: AccountType, name = 'Rainy day') {
  return make({
    type: 'TRANSFER',
    amount: '300.00',
    category: null,
    toAccount: { id: 'a2', name, type },
  })
}

describe('describeTransaction for transfers', () => {
  it('names both accounts and shows the amount without a sign', () => {
    const shown = describeTransaction(transferTo('SAVINGS'))

    expect(shown.emoji).toBe('⇄')
    expect(shown.name).toBe('Everyday → Rainy day')
    expect(shown.amountText).toBe('$300.00')
    expect(shown.isIncome).toBe(false)
  })

  it.each<AccountType>(['SAVINGS', 'INVESTMENT'])(
    'gives money moved into %s a Savings pill',
    (type) => {
      expect(describeTransaction(transferTo(type)).pill).toEqual({
        label: 'Savings',
        className: 'savings',
      })
    },
  )

  it.each<AccountType>(['CHEQUING', 'CREDIT_CARD', 'CASH'])(
    'gives money moved into %s a Transfer pill',
    (type) => {
      expect(describeTransaction(transferTo(type, 'Card')).pill).toEqual({
        label: 'Transfer',
        className: 'transfer',
      })
    },
  )
})

describe('describeTransaction for everything else', () => {
  it('still shows an expense with its category and a minus', () => {
    const shown = describeTransaction(make({}))

    expect(shown.name).toBe('Groceries')
    expect(shown.amountText).toBe('−$25.00')
  })
})

describe('signedAmount', () => {
  it.each<[Partial<Transaction>, string]>([
    [{ type: 'INCOME' }, '25.00'],
    [{ type: 'EXPENSE' }, '-25.00'],
    [{ type: 'LEND_OUT' }, '-25.00'],
    [{ type: 'LEND_BACK' }, '25.00'],
    [{ type: 'ADJUSTMENT', amount: '-3.15' }, '-3.15'],
    [{ type: 'TRANSFER' }, '0.00'],
  ])('%o counts as %s', (changes, expected) => {
    expect(signedAmount(make(changes))).toBe(expected)
  })
})
