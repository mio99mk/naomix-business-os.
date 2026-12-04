import test from 'node:test';import assert from 'node:assert/strict';import {match,mastery,profitCents} from '../lib/business.mjs';
test('matching fails closed',()=>{assert.equal(match([]),false);assert.equal(match([true,null]),false);assert.equal(match([true,false]),false);assert.equal(match([true,true]),true)});
test('mastery boundary',()=>{assert.equal(mastery(19,20),true);assert.equal(mastery(18,20),false);assert.throws(()=>mastery(0,0))});
test('integer cents profit',()=>{assert.equal(profitCents(10000n,7500n),2500n);assert.equal(profitCents(100n,200n),-100n);assert.throws(()=>profitCents(1,2))});
