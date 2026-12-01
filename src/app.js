import { guest, migrate, recordDiscovery, journeyInfo, addDiscovery } from './journeys.js';
import { quote, setBudget } from './budget.js';
import { generate } from './generator.js';
import { accountAction } from './accounts.js';
import { propose, applyProposal } from './planning.js';
import { receive, pending, acceptImport, inbox, inboundReady } from './imports.js';
import { directions } from './mobility.js';
import {
  all,
  first,
  query,
  run,
  changes,
  seed,
  uid,
  stamp,
  str,
  need,
  statusError,
  isoDay,
  digest,
  validDay,
} from './catalog.js';
import { publicView, journeyView, interactive, shell, esc } from './views.js';
import { current, safeUser, auth, throttle, adminRole } from './auth.js';
import {
  dashboard,
  tripFor,
  createTrip,
  updateTrip,
  tripDetails,
  limits,
  saveEntry,
  removeEntry,
  invite,
  claim,
} from './trips.js';
import { fields } from './fields.js';
import { upload, original, fileUpdate, replaceOriginal } from './files.js';
import { intelligence } from './intelligence.js';
import { adminData, adminWrite } from './admin.js';
import { billingReady, checkout, webhook } from './billing.js';
import { reminders } from './reminders.js';
const html = (s) => new Response(s, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
const initialized = new WeakMap();
function setup(env) {
  if (!initialized.has(env.DB))
    initialized.set(
      env.DB,
      seed(env).catch((e) => {
        initialized.delete(env.DB);
        throw e;
      }),
    );
  return initialized.get(env.DB);
}
export async function handle(req, env) {
  const url = new URL(req.url),
    path = url.pathname;
  try {
    if (env.asset) {
      const r = await env.asset(path);
      if (r) return r;
    }
    await setup(env);
    if (path === '/api/stripe/webhook' && req.method === 'POST')
      return Response.json(await webhook(req, env));
    if (['/api/inbound/email', '/api/inbound/partner'].includes(path) && req.method === 'POST')
      return Response.json(await receive(req, env, path.split('/').pop()));
    if (!['GET', 'HEAD', 'POST'].includes(req.method)) statusError(405, 'Método inválido.');
    if (req.method === 'POST') {
      if (req.headers.get('origin') !== (env.PUBLIC_ORIGIN || url.origin))
        statusError(403, 'Origem inválida. Reabra a Vianu no endereço configurado.');
      if (Number(req.headers.get('content-length')) > 9 * 1048576)
        statusError(413, 'Envio muito grande.');
    }
    const u = await current(req, env);
    if (path.startsWith('/api/')) {
      const p = path.split('/').slice(2),
        post = req.method === 'POST',
        json = async () => {
          if (!(req.headers.get('content-type') || '').includes('application/json'))
            statusError(415, 'Envie JSON.');
          let b;
          try {
            const s = await req.text();
            if (s.length > 80000) statusError(413, 'Envio muito grande.');
            b = JSON.parse(s);
          } catch (e) {
            if (e.status) throw e;
            statusError(400, 'JSON inválido.');
          }
          need(b && typeof b === 'object' && !Array.isArray(b), 'Dados inválidos.');
          return b;
        };
      if (p[0] === 'journey' && post && ['begin', 'event'].includes(p[1]))
        return guest(req, env, p[1], await json());
      if (p[0] === 'auth' && post) return auth(req, env, p[1], await json());
      if (!u) statusError(401, 'Entre para continuar.');
      let out;
      if (p[0] === 'journey' && post && p[1] === 'save')
        out = await migrate(req, env, u, await json());
      else if (p[0] === 'files' && p[1]) {
        if (!post)
          return original(
            env,
            u,
            p[1],
            url.searchParams.has('download'),
            url.searchParams.has('offline'),
          );
        out =
          p[2] === 'replace'
            ? await replaceOriginal(req, env, u, p[1])
            : await fileUpdate(env, u, p[1], await json());
      } else if (p[0] === 'fx' && !post)
        out = await quote(url.searchParams.get('from'), url.searchParams.get('to'));
      else if (p[0] === 'pending' && post) out = await pending(env, u, (await json()).token);
      else if (p[0] === 'join' && post) out = await claim(env, u, await json());
      else if (p[0] === 'trips' && !p[1])
        out = post ? await createTrip(env, u, await json()) : await dashboard(env, u);
      else if (p[0] === 'trips' && p[1]) {
        if (!post) {
          if (p[2] === 'discover')
            return Response.json(await journeyInfo(env, u, await tripFor(env, u, p[1])));
          if (p[2]) statusError(404, 'Rota desconhecida.');
          out = await tripDetails(env, u, p[1]);
        } else {
          const t = await tripFor(
            env,
            u,
            p[1],
            ['budget', 'inbox', 'invite', 'revoke', 'member', 'snapshot', 'unpublish'].includes(
              p[2],
            )
              ? 'owner'
              : ['discover', 'feedback', 'assistant', 'directions'].includes(p[2])
                ? 'read'
                : 'write',
          );
          if (p[2] === 'files') out = await upload(req, env, u, t);
          else {
            const b = await json();
            if (!p[2]) out = await updateTrip(env, u, t.id, b);
            else if (p[2] === 'discover-add') out = await addDiscovery(env, u, t, b);
            else if (p[2] === 'discover') out = await recordDiscovery(env, u, t, b);
            else if (p[2] === 'entries')
              out = b.remove
                ? await removeEntry(env, t, p[3], b)
                : await saveEntry(env, u, t, b.kind, b, p[3]);
            else if (p[2] === 'generate') {
              await throttle(env, 'generator:' + u.id, 30, 600);
              out = await generate(env, u, t, b);
            } else if (p[2] === 'reuse') {
              const source = await tripFor(env, u, str(b.trip));
              need(t.id !== source.id, 'Selecione outra viagem.');
              const rows = await all(
                env,
                "SELECT * FROM entries WHERE trip=? AND kind='checklist' LIMIT 200",
                source.id,
              );
              const statements = rows.map((e) =>
                query(
                  env,
                  "INSERT OR IGNORE INTO entries SELECT ?,?,?,'checklist',?,'','',?,1,? WHERE NOT EXISTS(SELECT 1 FROM entries WHERE trip=? AND kind='checklist' AND title=?)",
                  uid(),
                  t.id,
                  u.id,
                  e.title,
                  JSON.stringify({ ...JSON.parse(e.data), done: false, person: '' }),
                  stamp(),
                  t.id,
                  e.title,
                ),
              );
              if (statements.length) await env.DB.batch(statements);
              out = { ok: true };
            } else if (p[2] === 'budget') out = await setBudget(env, t, b);
            else if (p[2] === 'accounts') {
              if ((await limits(env, t)).code === 'free')
                statusError(403, 'Contas e câmbio entre saldos requerem Trip Pass ou Plus.');
              out = await accountAction(env, t, b);
            } else if (p[2] === 'optimize')
              out = b.apply ? await applyProposal(env, t, b) : await propose(env, t, b);
            else if (p[2] === 'inbox') out = await inbox(env, t, u);
            else if (p[2] === 'import') out = await acceptImport(env, u, t, b);
            else if (p[2] === 'feedback') {
              need(
                await first(
                  env,
                  "SELECT id FROM entries WHERE id=? AND trip=? AND kind IN ('lugares','roteiro')",
                  str(b.id),
                  t.id,
                ),
                'Sugestão inválida.',
              );
              await run(
                env,
                'INSERT INTO feedback VALUES(?,?,?,?) ON CONFLICT(entry,uid) DO UPDATE SET vote=excluded.vote,comment=excluded.comment',
                str(b.id),
                u.id,
                b.vote ? 1 : 0,
                str(b.comment, 600),
              );
              out = { ok: true };
            } else if (p[2] === 'invite') out = await invite(env, u, t, b);
            else if (p[2] === 'revoke') {
              await run(
                env,
                'DELETE FROM invitations WHERE trip=? AND substr(token,1,16)=? AND claimed IS NULL',
                t.id,
                str(b.id),
              );
              out = { ok: true };
            } else if (p[2] === 'member') {
              need(b.uid !== u.id, 'Proprietário não pode ser removido.');
              if (b.role === 'Remover')
                await run(env, 'DELETE FROM members WHERE trip=? AND uid=?', t.id, str(b.uid));
              else {
                need(['Editor', 'Visualizador'].includes(b.role), 'Perfil inválido.');
                await run(
                  env,
                  'UPDATE members SET role=? WHERE trip=? AND uid=?',
                  b.role,
                  t.id,
                  str(b.uid),
                );
              }
              out = { ok: true };
            } else if (p[2] === 'directions') out = await directions(env, u, t, b);
            else if (p[2] === 'assistant') {
              await throttle(env, 'assistant:' + u.id, 40, 300);
              out = await intelligence(env, u, t, b.op, b);
            } else if (p[2] === 'snapshot') {
              need(b.confirm === true, 'Confirme a criação do resumo.');
              const id = uid(),
                n = await first(
                  env,
                  "SELECT count(*) n FROM entries WHERE trip=? AND kind='roteiro' AND json_extract(data,'$.done')=1",
                  t.id,
                );
              await run(
                env,
                'INSERT INTO snapshots VALUES(?,?,?,?,?)',
                id,
                t.id,
                u.id,
                JSON.stringify({ destination: t.destination, completed: n.n }),
                stamp(),
              );
              out = { id };
            } else if (p[2] === 'unpublish') {
              await run(env, 'DELETE FROM snapshots WHERE trip=?', t.id);
              out = { ok: true };
            } else statusError(404, 'Ação desconhecida.');
          }
        }
      } else if (p[0] === 'notices') {
        if (post) {
          await run(env, 'UPDATE notices SET seen=1 WHERE uid=?', u.id);
          out = { ok: true };
        } else {
          await reminders(env, u.id);
          out = await all(
            env,
            'SELECT * FROM notices WHERE uid=? ORDER BY created DESC LIMIT 150',
            u.id,
          );
        }
      } else if (p[0] === 'profile') {
        if (post) {
          const b = await json();
          need(str(b.name, 80), 'Informe o nome.');
          const minutes = Number(b.minutes);
          need([15, 30, 60, 180, 1440].includes(minutes), 'Antecedência inválida.');
          await env.DB.batch([
            query(env, 'UPDATE users SET name=? WHERE id=?', str(b.name, 80), u.id),
            query(
              env,
              'INSERT INTO preferences VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET minutes=excluded.minutes,enabled=excluded.enabled',
              u.id,
              minutes,
              b.enabled ? 1 : 0,
            ),
          ]);
          out = { ok: true };
        } else
          out = {
            pref: await first(env, 'SELECT * FROM preferences WHERE uid=?', u.id),
            tickets: await all(
              env,
              'SELECT * FROM support WHERE uid=? ORDER BY created DESC',
              u.id,
            ),
          };
      } else if (p[0] === 'support' && post) {
        const b = await json();
        need(str(b.subject) && str(b.body), 'Informe o assunto e a mensagem.');
        await run(
          env,
          'INSERT INTO support(id,uid,subject,body,created) VALUES(?,?,?,?,?)',
          uid(),
          u.id,
          str(b.subject, 120),
          str(b.body, 4000),
          stamp(),
        );
        out = { ok: true };
      } else if (p[0] === 'billing') {
        out = post
          ? await checkout(env, u, await json())
          : {
              ready: billingReady(env),
              plans: await all(env, 'SELECT * FROM plans ORDER BY price'),
              payments: await all(
                env,
                'SELECT * FROM payments WHERE uid=? ORDER BY created DESC',
                u.id,
              ),
              customer: !!u.customer,
            };
      } else if (p[0] === 'admin')
        out = post ? await adminWrite(env, u, p[1], await json()) : await adminData(env, u);
      else statusError(404, 'Rota desconhecida.');
      return Response.json(out);
    }
    if (req.method === 'POST') statusError(405, 'Método inválido.');
    const guides = await all(env, 'SELECT * FROM content WHERE published=1 ORDER BY rowid'),
      plans = await all(env, 'SELECT * FROM plans ORDER BY price'),
      boot = {
        user: safeUser(u, env),
        hosted: !env.LOCAL,
        mail: !!(env.RESEND_API_KEY && env.MAIL_FROM && env.PUBLIC_ORIGIN),
        inbound: inboundReady(env),
        routing: !!env.GOOGLE_ROUTES_API_KEY,
        ai: !!env.OPENAI_API_KEY,
      };
    if (path === '/explorar' || path === '/app/viagens/nova') return html(journeyView(boot));
    if (path === '/app' && !u) return Response.redirect(url.origin + '/', 303);
    if (
      path === '/' &&
      u &&
      !url.searchParams.has('inicio') &&
      (await first(
        env,
        'SELECT t.id FROM trips t LEFT JOIN members m ON m.trip=t.id AND m.uid=? WHERE t.owner=? OR m.uid IS NOT NULL LIMIT 1',
        u.id,
        u.id,
      ))
    )
      return Response.redirect(url.origin + '/app', 303);
    const pub = publicView(path, u, guides, plans, boot);
    if (pub) return html(pub);
    if (path.startsWith('/resumo/')) {
      const row = await first(env, 'SELECT payload FROM snapshots WHERE id=?', path.split('/')[2]);
      if (!row) statusError(404, 'Resumo indisponível.');
      const x = JSON.parse(row.payload);
      return html(
        shell(
          'Memórias de viagem',
          '<main class="wrap section" id="main"><span class="eyebrow">Memórias da viagem</span><h1>' +
            esc(x.destination) +
            '</h1><p>' +
            x.completed +
            ' atividades concluídas.</p></main>',
        ),
      );
    }
    if (['/cadastro', '/login', '/acesso', '/recuperar', '/convite', '/adicionar'].includes(path))
      return html(interactive('Acesso', boot));
    if (path === '/admin' || path === '/app' || path.startsWith('/app/')) {
      if (!u) {
        const next = path + url.search;
        return Response.redirect(url.origin + '/login?seguir=' + encodeURIComponent(next), 303);
      }
      if (path === '/admin' && !adminRole(env, u))
        statusError(403, 'Acesso administrativo restrito.');
      boot.fields = fields;
      boot.guides = guides.map((g) => ({ slug: g.slug, city: g.city }));
      return html(interactive(path === '/admin' ? 'Administração' : 'Minhas viagens', boot));
    }
    statusError(404, 'Página não encontrada.');
  } catch (e) {
    const status = e.status || 500;
    if (!e.status) console.error('vianu.request_failed', req.method, e.name);
    const message = e.status ? e.message : 'Não foi possível concluir a operação.';
    return path.startsWith('/api/')
      ? Response.json({ error: message }, { status })
      : new Response(
          shell(
            String(status),
            '<main id="main" class="wrap section"><h1>' +
              esc(message) +
              '</h1><a class="btn outline" href="/">Voltar ao início</a></main>',
          ),
          { status, headers: { 'content-type': 'text/html; charset=utf-8' } },
        );
  }
}
export async function secure(req, env) {
  let result;
  try {
    result = await handle(req, env);
  } catch (e) {
    result = Response.json(
      { error: e.status ? e.message : 'Falha ao concluir a operação.' },
      { status: e.status || 500 },
    );
  }
  const r = new Response(result.body, result);
  r.headers.set('X-Content-Type-Options', 'nosniff');
  r.headers.set('Referrer-Policy', 'strict-origin');
  r.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  if (!r.headers.has('Cache-Control')) r.headers.set('Cache-Control', 'private, no-store');
  if (!r.headers.has('Content-Security-Policy'))
    r.headers.set(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: https://tile.openstreetmap.org; connect-src 'self'; object-src 'self' blob:; frame-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'self' https://*.chatgpt.com https://chatgpt.com",
    );
  return r;
}
