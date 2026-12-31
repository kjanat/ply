import { argsError, type PlyError } from './errors.js';
import type { Result } from './result.js';
import { withDefaults } from './absent.js';
import { planPackPush, pushPackChecked, type PackPushOptions, type PackPushOutcome, type PushResult } from './push.js';
import { checkPushCaps, receiveCaps, noWants, type CapsTransport, type PushWants } from './advertise.js';

export * from './advertise.js';

export { createPushWithOptions, pushWithOptions, resolveAmbiguousByTip } from './push.js';

// pushWithOptions for a pack the caller already has (push.ts PackPushOptions). A request that cannot be sent is refused
// first: the advertisement GET and the pack are only touched for one that can.
export type CheckedPackPushOptions = Omit<PackPushOptions, 'checked'> & PushWants;
// pushPack with whether the push request was sent (push.ts PackPushOutcome): a refusal here or a failed advertisement
// read is `sent: 'no'`, with nothing sent to receive-pack (the push cannot have landed), and so is push.ts's own
// refusal or a request whose body was never pulled. transfer.ts reads this, never the error's code.
export async function pushPackOutcome(t: CapsTransport, options: CheckedPackPushOptions): Promise<PackPushOutcome> {
  const { atomic: _atomic, pushOptions: _pushOptions, ...opts } = options;
  const { atomic, pushOptions } = withDefaults(options, noWants());
  const planned = planPackPush(opts, t.limits);
  if (!planned.ok) return { sent: 'no', result: planned };
  if (!atomic && pushOptions.length === 0) return pushPackChecked(t, opts);
  const caps = await receiveCaps(t);
  if (!caps.ok) return { sent: 'no', result: caps };
  const checked = checkPushCaps(caps.value, { atomic, pushOptions });
  if (!checked.ok) return { sent: 'no', result: checked };
  return pushPackChecked(t, { ...opts, checked: checked.value });
}
export async function pushPack(t: CapsTransport, options: CheckedPackPushOptions): Promise<Result<PushResult, PlyError>> {
  const shape = argsError('pushPack', [['transport', t, 'object'], ['options', options, 'object']]);
  if (shape !== null) return shape;
  const sent = await pushPackOutcome(t, options);
  return sent.result;
}
