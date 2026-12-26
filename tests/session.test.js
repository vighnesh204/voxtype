import assert from 'node:assert/strict'
import test from 'node:test'
import { initialSession, reduceSession } from '../src/core/session.js'

const start = { type: 'start' }
const listening = reduceSession(initialSession, start)
const { sessionId } = listening
const processing = reduceSession(listening, { type: 'stop', sessionId })
const result = { type: 'result', sessionId, text: ' Sample 01 ' }
const review = reduceSession(processing, result)

test('start, stop, result and dismiss preserve the session ID and clear review text', () => {
  assert.equal(initialSession.status, 'idle')
  assert.equal(listening.status, 'listening')
  assert.deepEqual(processing, { status: 'processing', sessionId, text: '' })
  assert.deepEqual(review, { status: 'review', sessionId, text: result.text })
  const dismissed = reduceSession(review, { type: 'dismiss', sessionId })
  assert.deepEqual(dismissed, { status: 'idle', sessionId, text: '' })
  assert.notEqual(reduceSession(dismissed, start).sessionId, sessionId)
})

test('duplicate activation never interrupts an active session or replaces a review', () => {
  for (const state of [listening, processing, review]) {
    assert.equal(reduceSession(state, start), state)
  }
})

test('silence returns to idle without a review', () => {
  for (const text of ['', '  \t\n']) {
    const silent = reduceSession(processing, { ...result, text })
    assert.equal(silent.status, 'idle')
    assert.equal(silent.text, '')
    assert.equal(reduceSession(silent, result), silent)
  }
})

test('cancel clears each active phase and invalidates pending replies', () => {
  for (const state of [listening, processing, review]) {
    const cancelled = reduceSession(state, { type: 'cancel', sessionId })
    assert.deepEqual(cancelled, { status: 'idle', sessionId, text: '' })
    assert.equal(reduceSession(cancelled, result), cancelled)
  }
})

test('late events cannot stop, cancel or supply text to a restarted session', () => {
  const cancelled = reduceSession(processing, { type: 'cancel', sessionId })
  const next = reduceSession(cancelled, start)
  assert.notEqual(next.sessionId, sessionId)
  assert.equal(reduceSession(next, { type: 'stop', sessionId }), next)
  const waiting = reduceSession(next, { type: 'stop', sessionId: next.sessionId })
  assert.equal(reduceSession(waiting, result), waiting)
  assert.equal(reduceSession(waiting, { type: 'cancel', sessionId }), waiting)
  assert.equal(reduceSession(waiting, { ...result, sessionId: next.sessionId }).status, 'review')
})

test('out-of-order, duplicate and malformed events leave state unchanged', () => {
  assert.equal(reduceSession(listening, result), listening)
  assert.equal(reduceSession(processing, { type: 'dismiss', sessionId }), processing)
  assert.equal(reduceSession(processing, { type: 'stop', sessionId }), processing)
  assert.equal(reduceSession(processing, { type: 'cancel' }), processing)
  assert.equal(reduceSession(processing, { ...result, text: {} }), processing)
  assert.equal(reduceSession(review, { ...result, text: 'Replacement' }), review)
})
