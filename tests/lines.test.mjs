import assert from 'node:assert/strict'
import test from 'node:test'
import { LINES, again, remark } from '../src/lines.ts'

test('it never makes the same remark twice running', () => { for (const when of Object.keys(LINES)) { let last; for (let i = 0; i < 200; i++) { const line = remark(when); assert.notEqual(line, last, when); last = line } } })
test('it has heard "one more game" before', () => { assert.equal(again(1), again(2)); assert.notEqual(again(2), again(3)) })
