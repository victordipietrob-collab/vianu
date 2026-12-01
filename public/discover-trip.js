import { api, h, modal, notify, dialog } from './ui.js';
import { experiences } from './experiences.js';
import { popularPlaces, searchPlaces, normalize } from './geo.js';
import { km, recommend } from './journey-engine.js';
import { experienceCard, experienceInfo, swipeCard } from './journey.js';

export async function tripDiscovery(root, { ctx, endpoint, write }) {
  const data = await api(endpoint + '/discover'),
    vote = Object.fromEntries(data.choices.map((v) => [v.experience, v.choice]));
  let cities = data.version?.cities;
  if (!cities) {
    const names = [ctx.trip.destination, ...ctx.trip.cities.split(/[,→]/)]
      .map((s) => s.trim())
      .filter(Boolean);
    cities = [];
    for (const name of names) {
      const match =
        popularPlaces.find((c) => normalize(c.name) === normalize(name)) ||
        (await searchPlaces(name)).find(
          (c) => c.type !== 'country' && normalize(c.name) === normalize(name),
        );
      if (match) cities.push(match);
    }
  }
  const labels = new Map(cities.map((c) => [c.id, c.name])),
    pool = experiences.filter((e) => labels.has(e.cityId)),
    history = [];
  const hotel = ctx.entries.find(
    (e) => e.kind === 'reservas' && e.data.category === 'Hospedagem' && e.data.lat && e.data.lon,
  );
  const inPlan = new Set(
    ctx.entries.filter((e) => e.kind === 'roteiro').map((e) => e.data.journeyItem),
  );
  const filters = [
    'Tudo',
    'Até 2 horas',
    'Lugares pouco conhecidos',
    'O que fazer hoje',
    'Perto de mim',
    'Perto da hospedagem',
    'Dia de chuva',
    'Gastronomia',
    'Gratuitas',
    'Vida noturna',
    'Em família',
    'Em casal',
    'Guardadas',
    'Nossos matches',
  ];
  let active = filters[0],
    here,
    busy = false,
    matches = data.matches;
  function fits(e) {
    switch (active) {
      case 'Lugares pouco conhecidos':
        return !e.classic;
      case 'O que fazer hoje': {
        const today = new Intl.DateTimeFormat('sv-SE', { timeZone: ctx.trip.tz }).format(
          new Date(),
        );
        const city = data.version?.dayCities?.[today];
        return (!city || city === e.cityId) && !inPlan.has(e.id);
      }
      case 'Até 2 horas':
        return e.minutes <= 120;
      case 'Perto de mim':
        return here && km(here, e) <= 3;
      case 'Perto da hospedagem':
        return hotel && km(hotel.data, e) <= 3;
      case 'Dia de chuva':
        return ['Museus', 'Gastronomia'].includes(e.category);
      case 'Gastronomia':
      case 'Vida noturna':
        return e.category === active;
      case 'Gratuitas':
        return e.free === true;
      case 'Em família':
        return e.tags.includes('Família');
      case 'Em casal':
        return e.tags.includes('Experiências românticas');
      default:
        return true;
    }
  }
  function button(label, action, value = '') {
    return (
      '<button class="btn outline" type="button" data-dis="' +
      action +
      '" data-id="' +
      h(value) +
      '">' +
      h(label) +
      '</button>'
    );
  }
  async function choose(e, value, undo = false) {
    if (busy || !e) return;
    busy = true;
    try {
      await api(endpoint + '/discover', { id: e.id, choice: value });
      if (!undo) history.push([e, vote[e.id] || 'clear']);
      if (value === 'clear') delete vote[e.id];
      else vote[e.id] = value;
      const updated = (await api(endpoint + '/discover')).matches;
      if (!matches.some((m) => m.experience === e.id) && updated.some((m) => m.experience === e.id))
        notify('Vocês combinaram nessa experiência!');
      matches = updated;
      render();
    } catch (err) {
      notify(err.message);
    } finally {
      busy = false;
    }
  }
  function render() {
    const saved = active === 'Guardadas',
      group = active === 'Nossos matches',
      list =
        saved || group
          ? pool.filter((e) =>
              saved
                ? ['yes', 'maybe'].includes(vote[e.id])
                : matches.some((m) => m.experience === e.id),
            )
          : recommend(pool, { cities, decisions: vote, interests: [], special: [] }).filter(fits);
    const e = list[0];
    root.innerHTML =
      '<h2>Descobrir</h2><div class="tools discoveryFilters">' +
      filters
        .map(
          (s) =>
            '<button type="button" class="btn ' +
            (s === active ? 'primary' : 'outline') +
            '" aria-pressed="' +
            (s === active) +
            '" data-dis="filter" data-id="' +
            h(s) +
            '">' +
            h(s) +
            '</button>',
        )
        .join('') +
      '</div>';
    if (saved || group) {
      root.innerHTML += list
        .map(
          (e) =>
            '<section class="panel"><h3>' +
            h(e.title) +
            '</h3><p>' +
            h(labels.get(e.cityId)) +
            ' · ' +
            (group
              ? matches.find((m) => m.experience === e.id).votes + ' viajantes querem conhecer'
              : vote[e.id] === 'yes'
                ? 'Quero conhecer'
                : 'Talvez') +
            '</p><div class="tools">' +
            button('Detalhes', 'info', e.id) +
            (write && !inPlan.has(e.id)
              ? button('Adicionar ao roteiro', 'add', e.id)
              : inPlan.has(e.id)
                ? '<span>Já está no roteiro</span>'
                : '') +
            '</div></section>',
        )
        .join('');
    } else if (e) {
      root.innerHTML +=
        '<div class="permanentDeck">' +
        experienceCard(e, labels.get(e.cityId)) +
        '<div class="tools">' +
        button('Vou passar', 'no', e.id) +
        button('Talvez', 'maybe', e.id) +
        button('Quero conhecer', 'yes', e.id) +
        button('Detalhes', 'info', e.id) +
        '</div></div>';
      swipeCard(root.querySelector('.experienceCard'), (v) => choose(e, v));
    }
    if (!list.length)
      root.innerHTML +=
        '<p class="panel">' +
        (group
          ? 'As experiências escolhidas por pelo menos dois viajantes aparecem aqui.'
          : saved
            ? 'As experiências que você guardar aparecem aqui.'
            : active === 'Perto da hospedagem' && !hotel
              ? 'Adicione as coordenadas da hospedagem em Reservas.'
              : 'Nenhuma experiência disponível com estes critérios.') +
        '</p>';
    if (history.length) root.innerHTML += button('Desfazer última escolha', 'undo');
  }
  root.onclick = async (ev) => {
    const b = ev.target.closest('[data-dis]');
    if (!b || busy) return;
    const a = b.dataset.dis,
      id = b.dataset.id,
      e = pool.find((p) => p.id === id);
    try {
      if (a === 'filter') {
        active = id;
        if (active === 'Perto de mim' && !here) {
          const pos = await new Promise((ok, fail) =>
            navigator.geolocation.getCurrentPosition(ok, fail, { timeout: 9000 }),
          );
          here = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        }
        render();
      } else if (a === 'info') modal(e.title, experienceInfo(e, labels.get(e.cityId)));
      else if (a === 'undo') {
        const [p, previous] = history[history.length - 1];
        await choose(p, previous, true);
        if (vote[p.id] === (previous === 'clear' ? undefined : previous)) history.pop();
        render();
      } else if (a === 'add') {
        const body = modal(
          'Adicionar ao roteiro',
          '<form class="form"><p>' +
            h(e.title) +
            ' · cerca de ' +
            e.minutes +
            ' min</p><div class="fields"><label>Data (opcional)<input type="date" name="day"></label><label>Hora local (opcional)<input type="time" name="time"></label></div><p class="formError" role="alert"></p><button class="btn primary">Incluir experiência</button></form>',
        );
        body.querySelector('form').onsubmit = async (ev) => {
          ev.preventDefault();
          const form = ev.currentTarget;
          try {
            await api(endpoint + '/discover-add', {
              id: e.id,
              ...Object.fromEntries(new FormData(form)),
            });
            inPlan.add(e.id);
            dialog.close();
            render();
            notify('Experiência incluída no roteiro.');
          } catch (err) {
            form.querySelector('.formError').textContent = err.message;
          }
        };
      } else await choose(e, a);
    } catch (err) {
      notify(err.message);
      render();
    }
  };
  render();
}
