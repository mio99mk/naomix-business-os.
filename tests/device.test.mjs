import test from 'node:test';
import assert from 'node:assert/strict';
import {deviceLabel} from '../lib/device.mjs';

test('device labels', () => {
  assert.equal(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'), 'iPhone · Safari');
  assert.equal(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0'), 'Windows · Edge');
  assert.equal(deviceLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'), 'Mac · Chrome');
  assert.equal(deviceLabel('Mozilla/5.0 (Linux; Android 14) Firefox/130.0'), 'Android · Firefox');
  assert.equal(deviceLabel(''), 'Непознат уред');
  assert.ok(deviceLabel('x'.repeat(5000)).length < 80);
});
