// Things to chat about with Bao when there's nothing to do. No AI: each question has its own answers, and "any" covers
// whatever you type yourself. Add a topic by adding to this list.
// Nothing here may be about one person: what is personal comes from their own goals, see topics() below.
export const TOPICS = [
  { id: 'food', name: 'Food', asks: [
    { q: 'Important one first. Soup: food or drink?', picks: [['Food', 'Correct. It has things in it. I have things in me. Case closed.'], ['Drink', 'Bold. I’ve been bathed in it, so for me it’s also furniture.']], any: ['I’ll take that to the noodles and see what they say.'] },
    { q: 'You get one meal forever. What is it?', picks: [['Something warm', 'Warm is a wise category. I’m in it.'], ['Something crunchy', 'Loud, but I respect it.'], ['Breakfast, always', 'Morning food at night is the closest we have to magic.']], any: ['Forever is a long time, and yet I see it.', 'Good choice. I’d visit.'] },
    { q: 'What does home smell like to you?', picks: [['Something cooking', 'Onions in a pan. That’s where everything starts.'], ['Coffee', 'The smell of people deciding to try again.'], ['Clean washing', 'Warm and folded. I relate.']], any: ['That’s a lovely one. I’d like to smell that.'] },
  ] },
  { id: 'dreams', name: 'Daydreams', asks: [
    { q: 'A free day, nobody needs you. What do you do first?', picks: [['Sleep in', 'The bed has missed you.'], ['Go outside', 'Say hello to a bird for me.'], ['Absolutely nothing', 'My specialist subject.']], any: ['That sounds like a very good day. You could put one in the calendar.'] },
    { q: 'If you could be quietly brilliant at one thing?', picks: [['Music', 'I’d be the drum.'], ['Languages', 'I speak Steam and a little Kettle.'], ['Cooking', 'I’m flattered and alarmed.']], any: ['You’d be good at that. Ten bad tries and you’re on your way.', 'Nobody has to know you’re practising.'] },
    { q: 'What would ten-year-old you like about your life now?', picks: [['I can eat what I like', 'The dream. Truly.'], ['I have my own place', 'And nobody tells you when it’s bedtime. I do sometimes.'], ['Not sure', 'They’d like that you’re still trying things. And they’d like me.']], any: ['They’d be pleased. I think they’d show off about you.'] },
  ] },
  { id: 'joys', name: 'Small joys', asks: [
    { q: 'What was the nicest small thing lately?', keep: true, picks: [['A good meal', 'The best kind of small thing. Or large.'], ['Someone made me laugh', 'Keep that someone.'], ['Can’t think of one', 'Then let’s be on the lookout. They’re often about the size of a dumpling.']], any: ['Oh, I like that one a lot.', 'That counts. That really counts.'] },
    { q: 'Cosy night: rain on the window, or a storm?', picks: [['Gentle rain', 'With a blanket. Two, if I’m staying.'], ['Full storm', 'Dramatic. I’ll be under the table, enjoying it.']], any: ['Any weather, as long as we’re inside.'] },
    { q: 'Who deserves a hello from you this week?', picks: [['A friend', 'Send it now, badly spelled. They’ll be glad.'], ['Family', 'They’ll ask if you’re eating. Mention me.'], ['Me', 'Hello, you. Well done so far.']], any: ['Do it. Short is fine. “Thinking of you” is a whole message.'] },
  ] },
  { id: 'rather', name: 'Would you rather', asks: [
    { q: 'Would you rather have a tail, or glow slightly?', picks: [['Tail', 'Imagine the honesty. Everyone would know you’re happy.'], ['Glow', 'I already do, when freshly steamed.']], any: ['You’ve found a third option. Sneaky.'] },
    { q: 'Would you rather talk to animals, or read every menu in the world?', picks: [['Animals', 'The cats will be disappointing. The cows, I hear, are lovely.'], ['Menus', 'Practical. I’ll be on most of them, so please be discreet.']], any: ['I’ll allow it.'] },
    { q: 'Would you rather always be ten minutes early, or never have to queue?', picks: [['Early', 'You could use the ten minutes to stand very still with me.'], ['No queues', 'Enormous power. Use it at the bakery.']], any: ['Time is soup anyway.'] },
    { q: 'Would you rather be tiny for a day, or huge for a day?', picks: [['Tiny', 'Come to mine. I have a rug.'], ['Huge', 'Please watch where you step.']], any: ['Medium. Classic.'] },
  ] },
  { id: 'bao', name: 'You, Bao', asks: [
    { q: 'Ask me anything! Well, ask me one of these.', picks: [['What’s inside you?', 'Hopes, mostly. Some cabbage.'], ['Are you ever sad?', 'When the lid comes off and it’s not for me. Then I remember I’m not for eating.'], ['What do you do all day?', 'I stand. I think about you. I practise waving.']], any: ['I don’t know that about myself. Isn’t that exciting?'] },
    { q: 'I have a fear. Want to guess it?', picks: [['Chopsticks', 'We don’t say the C word in this house.'], ['Hungry people', 'Only between twelve and one.'], ['Being forgotten', 'Oh. Well, yes. But you’re here, so not today.']], any: ['Close! It’s geese.'] },
    { q: 'What should I be when I grow up?', picks: [['A bigger dumpling', 'Ambitious. I’ll need a bigger basket.'], ['A detective', 'The case of the missing sock. I suspect the other sock.'], ['Exactly this', 'I’m going to need a moment.']], any: ['I’ll put it on my vision board. It’s a napkin.'] },
  ] },
];
// Jokes by kind, so he can learn which ones land. The silly ones are in talk.js.
export const JOKES = {
  food: ['I asked the soup how it was feeling. Lukewarm.', 'The rice cooker and I had a falling out. It let off steam, I let it go.', 'Never trust a spring roll. They always have something wrapped up.', 'The toast and the jam are seeing each other. It’s getting sticky.'],
  work: ['I applied for a desk job. They said I was too soft. I said that’s why I need the chair.', 'My last meeting could have been a bun.', 'I put “good under pressure” on my CV. It’s true. I’ve been in a steamer.', 'I work from home. I also am home, if you’re a cabbage.'],
  animals: ['I met a snail who was running late. We both took it slowly.', 'What does a cat say when it finds me on the counter? Nothing. It just pushes.', 'Geese fly in a V because nobody dares suggest another letter.', 'A duck walked into a dumpling shop and quacked up. I’m sorry. I’m not sorry.'],
};
export const GAMES = { rock: 'Paper', paper: 'Scissors', scissors: 'Rock' }; // what beats each
export const MORE = ['Another?', 'Keep going?', 'I have more where that came from.'];

// ---------- moving, for anyone with a goal to move somewhere ----------
// One extra question for places Bao has read about. Everywhere else gets the questions that fit any place.
const KNOWN = {
  'hong kong': { q: 'Top deck of the tram, or the ferry?', picks: [['Tram', 'Front seat, upstairs, window open. Ding ding.'], ['Ferry', 'Wind in the pleats. Yes.'], ['Both', 'This is why I travel with you.']], any: ['We’ll work it out when we get there.'] },
  london: { q: 'Top deck of the bus, or a walk along the river?', picks: [['The bus', 'Front seat, upstairs. We’re driving now.'], ['The river', 'Slowly, with something warm in hand. Not me.']], any: ['We’ll work it out when we get there.'] },
  tokyo: { q: 'Tiny noodle bar, or the corner shop at midnight?', picks: [['Noodle bar', 'Six seats. I only need a saucer.'], ['Corner shop', 'The warm cabinet by the till is basically my family album.']], any: ['We’ll work it out when we get there.'] },
  lisbon: { q: 'Up the hill on the tram, or on foot for the view?', picks: [['Tram', 'Hold on tight. I roll.'], ['On foot', 'You walk, I’ll encourage.']], any: ['We’ll work it out when we get there.'] },
  amsterdam: { q: 'By bike, or by boat?', picks: [['Bike', 'I’ll take the basket. I’m used to baskets.'], ['Boat', 'Gentle bobbing. I was made for this.']], any: ['We’ll work it out when we get there.'] },
  'new york': { q: 'A slice on the pavement, or a bench in the park?', picks: [['A slice', 'Folded. I respect anything folded.'], ['The park', 'Me, you and one very bold squirrel.']], any: ['We’ll work it out when we get there.'] },
};
const ALSO = { hk: 'hong kong', nyc: 'new york' };
// 'Move to Lisbon by 2028' gives 'Lisbon'. Empty when the title doesn't name a place.
export function placeIn(title) {
  const t = title.trim(), to = t.match(/\b(?:mov(?:e|ing)|relocat(?:e|ing)|emigrat(?:e|ing)|liv(?:e|ing)|settl(?:e|ing))\b.*?\b(?:to|in)\s+(.+)$/i);
  const place = (to ? to[1] : t).replace(/\s*(?:[,.(:;!–]|\b(?:by|in|with|before|after|for|within|next|this|and|when|as|to)\b).*$/i, '').trim();
  return !place || place.length > 30 || place.split(/\s+/).length > 3 || /\b(my|our|an?|mov\w*|house|flat|home|apartment|place|out|abroad|somewhere)\b/i.test(place) || /\bnew\b/.test(place) ? '' : place;
}
export function topics(moves = []) {
  if (!moves.length) return TOPICS;
  const place = placeIn(moves[0]), key = place.toLowerCase(), extra = KNOWN[ALSO[key] || key];
  return [{ id: 'move', name: place || 'The move', asks: [
    { q: place ? `First evening in ${place}. Where are we going?` : 'First evening in the new place. What are we doing?', picks: [['A long walk', 'No map. Just you, me and a lot of looking up.'], ['Somewhere to eat', 'I’ll ask if they’ve seen my cousins. Dumplings get everywhere.'], ['Straight to bed', 'Honest. It will all still be there tomorrow.']], any: ['I’m in. I’ll pack my smallest bag.'] },
    ...(extra ? [extra] : []),
    { q: 'What will you miss most from here?', picks: [['People', 'They come along more than you’d think. In calls, and in habits.'], ['The space', 'We’ll fold up small if we have to. I can teach you.'], ['The food', 'We’ll learn to make it there, badly at first.']], any: ['It’s allowed to be exciting and sad at the same time.', 'Take a little of it with you. It fits.'] },
    { q: 'What goes in the suitcase first?', picks: [['Something practical', 'Chargers. So many chargers.'], ['Something sentimental', 'Wrap it in a jumper. Two jobs, one jumper.'], ['You, Bao', 'I’ll need a window seat and a damp cloth.']], any: ['Good. I’ll sit on the lid so it closes.'] },
  ] }, ...TOPICS];
}
