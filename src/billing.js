import {
  all,
  first,
  run,
  query,
  uid,
  stamp,
  isoDay,
  str,
  need,
  statusError,
  hex,
} from './catalog.js';
import { tripFor } from './trips.js';
export const billingReady = (env) =>
  !!(
    env.STRIPE_SECRET_KEY &&
    env.STRIPE_WEBHOOK_SECRET &&
    /^https:\/\//.test(env.PUBLIC_ORIGIN || '') &&
    env.CHECKOUT_ENABLED === 'true' &&
    env.LOCAL
  );
async function stripe(env, path, params, key) {
  const res = await fetch('https://api.stripe.com/v1/' + path, {
    method: params ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY,
      ...(params ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      ...(key ? { 'Idempotency-Key': key } : {}),
    },
    body: params ? new URLSearchParams(params) : undefined,
    signal: AbortSignal.timeout(18000),
  });
  if (!res.ok) statusError(502, 'O provedor de pagamentos não concluiu a solicitação.');
  return res.json();
}
export async function checkout(env, u, b) {
  if (!billingReady(env)) statusError(503, 'A contratação ainda não está aberta.');
  if (b.portal) {
    need(u.customer, 'Nenhum cliente de cobrança associado.');
    const s = await stripe(env, 'billing_portal/sessions', {
      customer: u.customer,
      return_url: env.PUBLIC_ORIGIN + '/app/assinatura',
    });
    return { url: s.url };
  }
  const pass = b.plan === 'pass';
  need(pass || b.plan === 'plus', 'Plano inválido.');
  const trip = pass ? await tripFor(env, u, str(b.trip), 'owner') : null;
  if (pass)
    need(
      trip.end && trip.end >= isoDay(trip.tz) && trip.premium_until < isoDay(trip.tz),
      'Selecione uma viagem atual ou futura sem passe ativo.',
    );
  else need(u.plus_until < stamp(), 'Sua assinatura já está ativa.');
  const p = await first(env, 'SELECT * FROM plans WHERE code=?', b.plan),
    id = uid(),
    base = env.PUBLIC_ORIGIN;
  await run(
    env,
    'INSERT INTO orders VALUES(?,?,?,?,?,?,NULL,?)',
    id,
    u.id,
    trip?.id || '',
    b.plan,
    p.price,
    'aberto',
    stamp(),
  );
  let params = {
    mode: pass ? 'payment' : 'subscription',
    client_reference_id: id,
    'metadata[order]': id,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'brl',
    'line_items[0][price_data][unit_amount]': String(p.price),
    'line_items[0][price_data][product_data][name]': pass ? 'Vianu Trip Pass' : 'Vianu Plus',
    success_url: base + '/app/assinatura',
    cancel_url: base + '/app/assinatura',
    allow_promotion_codes: 'false',
  };
  if (u.customer) params.customer = u.customer;
  else params.customer_email = u.email;
  if (!pass) {
    params['line_items[0][price_data][recurring][interval]'] = 'year';
    params['subscription_data[metadata][order]'] = id;
  }
  const s = await stripe(env, 'checkout/sessions', params, id);
  await run(env, 'UPDATE orders SET session=? WHERE id=?', s.id, id);
  return { url: s.url };
}
export async function webhook(req, env) {
  if (!env.STRIPE_WEBHOOK_SECRET || !env.STRIPE_SECRET_KEY)
    statusError(503, 'Cobrança indisponível.');
  const raw = await req.text(),
    parts = (req.headers.get('stripe-signature') || '').split(',').map((x) => x.split('=')),
    ts = parts.find(([a]) => a === 't')?.[1];
  if (!ts || Math.abs(Date.now() / 1000 - Number(ts)) > 300 || !/^\d+$/.test(ts))
    statusError(400, 'Assinatura inválida.');
  const enc = new TextEncoder(),
    key = await crypto.subtle.importKey(
      'raw',
      enc.encode(env.STRIPE_WEBHOOK_SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );
  let ok = false;
  for (const [k, v] of parts)
    if (k === 'v1' && /^[a-f0-9]{64}$/.test(v))
      ok =
        (await crypto.subtle.verify(
          'HMAC',
          key,
          Uint8Array.from(v.match(/../g), (x) => parseInt(x, 16)),
          enc.encode(ts + '.' + raw),
        )) || ok;
  if (!ok) statusError(400, 'Assinatura inválida.');
  const e = JSON.parse(raw),
    obj = e.data.object;
  if (!!e.livemode !== env.STRIPE_SECRET_KEY.startsWith('sk_live_'))
    statusError(400, 'Ambiente de pagamento inválido.');
  let o, amount, until, reference;
  if (
    ['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(e.type) &&
    obj.mode === 'payment' &&
    obj.payment_status === 'paid'
  ) {
    o = await first(
      env,
      'SELECT * FROM orders WHERE id=? AND plan=?',
      str(obj.metadata?.order),
      'pass',
    );
    need(
      o &&
        o.id === obj.client_reference_id &&
        obj.currency === 'brl' &&
        obj.amount_total === o.amount &&
        (!o.session || obj.id === o.session),
      'Pedido divergente.',
    );
    const t = await first(env, 'SELECT end FROM trips WHERE id=?', o.trip),
      p = await first(env, "SELECT days FROM plans WHERE code='pass'");
    const date = new Date(t.end + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() + p.days);
    until = date.toISOString().slice(0, 10);
    amount = obj.amount_total;
    reference = obj.id;
  } else if (e.type === 'invoice.paid') {
    const sub = obj.parent?.subscription_details?.subscription || obj.subscription;
    if (!sub) return { received: true };
    const subscription = await stripe(env, 'subscriptions/' + encodeURIComponent(sub));
    o = await first(
      env,
      'SELECT * FROM orders WHERE id=? AND plan=?',
      str(subscription.metadata?.order),
      'plus',
    );
    if (!o) return { received: true };
    need(
      obj.customer === subscription.customer &&
        obj.currency === 'brl' &&
        obj.amount_paid === o.amount,
      'Fatura divergente.',
    );
    const line = obj.lines?.data?.find(
      (l) => l.period?.end && (l.parent?.subscription_item_details || l.type === 'subscription'),
    );
    need(line, 'Período da assinatura ausente.');
    until = new Date(line.period.end * 1000).toISOString();
    amount = obj.amount_paid;
    reference = obj.id;
  } else return { received: true };
  const stmts = [
    query(
      env,
      'INSERT OR IGNORE INTO payments VALUES(?,?,?,?,?,?)',
      reference,
      o.uid,
      o.plan,
      amount,
      'BRL',
      stamp(),
    ),
    query(env, "UPDATE orders SET state='pago' WHERE id=?", o.id),
  ];
  if (o.plan === 'pass')
    stmts.push(
      query(
        env,
        'UPDATE trips SET premium_until=max(premium_until,?) WHERE id=? AND NOT EXISTS(SELECT 1 FROM audit WHERE id=?)',
        until,
        o.trip,
        'payment-' + reference,
      ),
    );
  else
    stmts.push(
      query(
        env,
        'UPDATE users SET plus_until=max(plus_until,?),customer=? WHERE id=?',
        until,
        obj.customer,
        o.uid,
      ),
    );
  stmts.push(
    query(
      env,
      'INSERT OR IGNORE INTO audit VALUES(?,?,?,?,?)',
      'payment-' + reference,
      'stripe',
      'Pagamento confirmado',
      o.id,
      stamp(),
    ),
  );
  await env.DB.batch(stmts);
  return { received: true };
}
