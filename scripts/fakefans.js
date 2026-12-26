// Fills a LOCAL app with 20 fake fans who chat and predict. 30% have the surname Rao or Yadav.
// Usage: npm run fakefans -- 45     (seconds to keep predicting; the server must be running)
const seconds = Number(process.argv[2]) || 45;
const base = `http://localhost:${process.env.PORT || 3000}/api`; // local only: these accounts share a known password
const PASSWORD = 'fake-fan-password';

const FIRST = ['Aarav', 'Diya', 'Rohit', 'Meera', 'Kabir', 'Sneha', 'Arjun', 'Priya', 'Vikram', 'Ananya',
  'Rahul', 'Isha', 'Nikhil', 'Pooja', 'Zoya', 'Karan', 'Neha', 'Sahil', 'Tara', 'Varun'];
const OTHER = ['Sharma', 'Patel', 'Iyer', 'Khan', 'Singh', 'Nair', 'Das'];
const CHAT = ['Come on!', 'What a match this is', 'Need a big over now', 'Great bowling', 'This is going to the last over'];

const special = Math.round(FIRST.length * 0.3);
const names = FIRST.map((first, i) => {
  const surname = i < special ? ['Rao', 'Yadav'][i % 2] : OTHER[i % OTHER.length];
  return `${first}_${surname}`;
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function call(path, { body, token } = {}) {
  const res = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  if (res.status === 429) { // too fast: wait as long as the server asks, then try again
    await sleep((Number(res.headers.get('retry-after')) || 1) * 1000);
    return call(path, { body, token });
  }
  return { status: res.status, data: await res.json() };
}

async function join(name) {
  const body = { name, password: PASSWORD };
  let reply = await call('/auth/register', { body });
  if (reply.status === 409) reply = await call('/auth/login', { body }); // made by an earlier run
  if (!reply.data.token) throw new Error(`${name}: ${reply.data.error}`);
  return { name, token: reply.data.token };
}

const fans = await Promise.all(names.map(join));
const count = (surname) => names.filter((n) => n.endsWith(`_${surname}`)).length;
console.log(`${fans.length} fans joined: ${count('Rao')} Rao, ${count('Yadav')} Yadav, ${fans.length - special} others`);

const { bands } = (await call('/matches/demo/predictions/options')).data;
let predictions = 0;
let messages = 0;
let lastOver = '';
const end = Date.now() + seconds * 1000;

for (const [i, fan] of fans.entries()) {
  const { status } = await call('/matches/demo/chat', { token: fan.token, body: { text: CHAT[i % CHAT.length] } });
  if (status === 201) messages += 1;
}
while (Date.now() < end) {
  const { openOver } = (await call('/matches/demo/predictions/options')).data;
  const over = JSON.stringify(openOver);
  if (over !== lastOver) {
    lastOver = over;
    const replies = await Promise.all(fans.map((fan) => {
      const band = bands[Math.floor(Math.random() * bands.length)].id;
      return call('/matches/demo/predictions', { token: fan.token, body: { ...openOver, band } });
    }));
    predictions += replies.filter((r) => r.status === 201).length;
  }
  await sleep(1000);
}

console.log(`${messages} chat messages, ${predictions} predictions`);
console.table((await call('/matches/demo/leaderboard')).data.leaders.map(({ name, points }) => ({ name, points })));
