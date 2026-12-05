/* global http, json, output, SUPABASE_URL, SUPABASE_KEY, APP_VERSION, ACTION */
/**
 * The second player in the Maestro E2E flows (BJ-318). It runs inside Maestro's `runScript`
 * (GraalJS: `http`, `json` and `output` are Maestro globals; values set on `output` persist
 * for the rest of the flow). It talks to the same Supabase project as the app, through the
 * public RPCs in docs/API.md and with the publishable key only.
 *
 * ACTION:
 *   host    sign in anonymously, create a 1-round room (letter K, Stad/Land/Djur): output.code
 *   start   start_game
 *   answer  submit the bot's answers for the current round
 *   advance advance_room (host continues from the round results; errors are ignored)
 */
function request(path, token, body) {
  const res = http.post(SUPABASE_URL + path, {
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: 'Bearer ' + (token || SUPABASE_KEY),
      'Content-Type': 'application/json',
      'x-app-version': APP_VERSION,
    },
    body: JSON.stringify(body),
  });
  if (res.status >= 300) throw new Error(path + ' → ' + res.status + ' ' + res.body);
  return res.body ? json(res.body) : null;
}

function rpc(name, p) {
  return request('/rest/v1/rpc/' + name, output.botToken, { p: p });
}

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, function () {
    return Math.floor(Math.random() * 16).toString(16);
  });
}

const category = (id, name) => ({ id: 'klassiker.' + id, name: name, custom: false, dict: id });

if (ACTION === 'host') {
  const session = request('/auth/v1/signup', null, { data: {} });
  output.botToken = session.access_token;
  rpc('ensure_profile', {});
  rpc('update_profile', { nickname: 'Robot', avatar: 'av01', ageConfirmed: true });
  const snap = rpc('create_room', {
    settings: {
      language: 'sv',
      maxPlayers: 4,
      rounds: 1,
      timePreset: 'snabb',
      stopRule: 'all_filled',
      letters: ['K'],
      categories: [category('stad', 'Stad'), category('land', 'Land'), category('djur', 'Djur')],
      reviewTimer: 10,
      hostOverride: false,
      chatMode: 'phrases',
      soleSurvivorBonus: false,
      lateJoinScore: 'zero',
    },
  });
  output.roomId = snap.room.id;
  output.code = snap.room.code;
} else if (ACTION === 'start') {
  rpc('start_game', { roomId: output.roomId });
} else if (ACTION === 'answer') {
  const snap = rpc('get_room_snapshot', { roomId: output.roomId });
  rpc('submit_answers', {
    roomId: output.roomId,
    roundId: snap.round.id,
    answers: ['Kiruna', 'Kenya', 'Kanin'],
    idempotencyKey: uuid(),
  });
} else if (ACTION === 'advance') {
  try {
    rpc('advance_room', { roomId: output.roomId });
  } catch {
    // Not due yet or already advanced: the app's own auto-advance moves the room on.
  }
} else {
  throw new Error('bot.js: unknown ACTION ' + ACTION);
}
