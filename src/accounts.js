import { all, first, run, uid, str, need, stamp, cents, currencyCodes } from './catalog.js';
export async function accounts(env, t) {
  const list = await all(env, 'SELECT * FROM accounts WHERE trip=? ORDER BY name', t.id);
  const transfers = await all(
    env,
    'SELECT * FROM transfers WHERE trip=? ORDER BY created DESC',
    t.id,
  );
  const entries = await all(
    env,
    "SELECT data FROM entries WHERE trip=? AND kind='financeiro'",
    t.id,
  );
  for (const a of list) {
    a.balance = a.opening;
    for (const tx of transfers) {
      if (tx.source === a.id) a.balance -= tx.debit;
      if (tx.target === a.id) a.balance += tx.credit;
    }
    for (const row of entries) {
      const d = JSON.parse(row.data);
      if (d.account === a.id && ['Antecipada', 'Realizada'].includes(d.state))
        a.balance -= cents(d.amount);
    }
  }
  return { list, transfers };
}
export async function accountAction(env, t, b) {
  if (b.op === 'create') {
    const name = str(b.name, 90),
      currency = str(b.currency),
      type = str(b.type, 80);
    need(name && currencyCodes.includes(currency), 'Informe nome e moeda.');
    const id = uid();
    await run(
      env,
      'INSERT INTO accounts VALUES(?,?,?,?,?,?)',
      id,
      t.id,
      name,
      type,
      currency,
      cents(b.opening || 0),
    );
    return { id };
  }
  need(b.op === 'transfer' && b.source !== b.target, 'Selecione duas contas diferentes.');
  const source = await first(
      env,
      'SELECT * FROM accounts WHERE id=? AND trip=?',
      str(b.source),
      t.id,
    ),
    target = await first(env, 'SELECT * FROM accounts WHERE id=? AND trip=?', str(b.target), t.id);
  need(source && target, 'Conta inválida.');
  const debit = cents(b.debit),
    credit = cents(b.credit);
  need(debit > 0 && credit > 0, 'Informe os valores de saída e entrada.');
  const id = str(b.key);
  need(/^[a-f0-9-]{36}$/.test(id), 'Identificador inválido.');
  await run(
    env,
    'INSERT OR IGNORE INTO transfers VALUES(?,?,?,?,?,?,?)',
    id,
    t.id,
    source.id,
    target.id,
    debit,
    credit,
    stamp(),
  );
  return { id };
}
