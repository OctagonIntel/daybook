// Things to chat about with Bao when there's nothing to do. No AI: each question has its own answers, and "any" covers
// whatever you type yourself. Add a topic by adding to this list.
export const TOPICS = [
  { id: 'food', name: 'Food', asks: [
    { q: 'Important one first. Soup: food or drink?', picks: [['Food', 'Correct. It has things in it. I have things in me. Case closed.'], ['Drink', 'Bold. I’ve been bathed in it, so for me it’s also furniture.']], any: ['I’ll take that to the noodles and see what they say.'] },
    { q: 'You get one meal forever. What is it?', picks: [['Something warm', 'Warm is a wise category. I’m in it.'], ['Something crunchy', 'Loud, but I respect it.'], ['Breakfast, always', 'Morning food at night is the closest we have to magic.']], any: ['Forever is a long time, and yet I see it.', 'Good choice. I’d visit.'] },
    { q: 'What does home smell like to you?', picks: [['Something cooking', 'Onions in a pan. That’s where everything starts.'], ['Coffee', 'The smell of people deciding to try again.'], ['Clean washing', 'Warm and folded. I relate.']], any: ['That’s a lovely one. I’d like to smell that.'] },
  ] },
  { id: 'hk', name: 'Hong Kong', asks: [
    { q: 'First evening in Hong Kong. Where are we going?', picks: [['The harbour', 'Lights on the water, and me on the railing. Hold on to me.'], ['Somewhere to eat', 'My cousins will be so pleased. And slightly nervous.'], ['Straight to bed', 'Honest. The city will still be there tomorrow. It doesn’t really sleep.']], any: ['I’m in. I’ll pack my smallest bag.'] },
    { q: 'Top deck of the tram, or the ferry?', picks: [['Tram', 'Front seat, upstairs, window open. Ding ding.'], ['Ferry', 'Wind in the pleats. Yes.'], ['Both', 'This is why I travel with you.']], any: ['We’ll work it out when we get there.'] },
    { q: 'What will you miss most from here?', picks: [['People', 'They come along more than you’d think. In calls, and in habits.'], ['The space', 'We’ll fold up small. I can teach you.'], ['The food', 'We’ll learn to make it there, badly at first.']], any: ['It’s allowed to be exciting and sad at the same time.', 'Take a little of it with you. It fits.'] },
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
export const GAMES = { rock: 'Paper', paper: 'Scissors', scissors: 'Rock' }; // what beats each
export const MORE = ['Another?', 'Keep going?', 'I have more where that came from.'];
