import test from 'node:test';
import assert from 'node:assert/strict';
import {assess,recommend} from '../lib/academy.mjs';
import {lessons} from '../content/academy-content.mjs';
test('24 unique subjects each have 3 independent checks',()=>{
  assert.equal(new Set(lessons.map(l=>l.id)).size,24);
  for(const l of lessons){assert.equal(new Set(l.questions.map(q=>q.prompt)).size,3);for(const q of l.questions)assert.equal(new Set(q.answers).size,3);assert.ok(l.practice&&l.example);assert.equal(new URL(l.source).protocol,'https:');}
});
test('partial scores use threshold, recall changes review interval',()=>{
  assert.equal(assess([0,0,1],95,2).streak,0);
  assert.equal(assess([0,0,1],65,2).days,7);
  assert.deepEqual(assess([0,2,1],95).missed,[1,2]);
  assert.equal(assess([0,0,0],95,100).days,30);
  assert.throws(()=>assess([0,0,0],101));assert.throws(()=>assess([0,1],95));
});
test('due review precedes new beginner lesson',()=>{
  assert.equal(recommend(lessons,[]).level,'Beginner');
  assert.equal(recommend(lessons,[{lesson_id:'tax',due_at:'2000-01-01',score:100,threshold:95}]).id,'tax');
});
