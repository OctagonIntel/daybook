// What counts as telling Bao something about you. Only clear statements are kept; anything else is just talk. No AI.
import { clean, when } from '../talk.js';

const VAGUE = /^(it|this|that|these|those|you|him|her|them|me|my|myself|everything|everyone|everybody|nothing|life|being|living|feeling|when|how|what|to)\b/, WHO = 'mum|mom|mother|dad|father|sister|brother|son|daughter|wife|husband|partner|girlfriend|boyfriend|fiancée?|friend|best friend|boss|manager|colleague|flatmate|roommate|neighbou?r|gran|grandma|granny|nan|grandad|grandpa|aunt|uncle|cousin|niece|nephew|cat|dog|pet|rabbit|bird|hamster|horse';
const DIETS = { vegetarian: 'vegetarian', veggie: 'vegetarian', vegan: 'vegan', pescatarian: 'pescatarian', coeliac: 'gluten', celiac: 'gluten', 'lactose intolerant': 'lactose', 'gluten free': 'gluten', 'gluten-free': 'gluten', 'dairy free': 'dairy', 'dairy-free': 'dairy' };
const DIET_SAYS = { vegetarian: 'You’re vegetarian', vegan: 'You’re vegan', pescatarian: 'You’re pescatarian' };
const parts = t => t.split(/,|\bor\b|\band\b|&/).map(x => x.trim().replace(/^(any|eating|the|a|an)\s+/, '')).filter(Boolean);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// Returns a list of { kind, value, who?, said }, empty when there is nothing to keep. said is how Bao would put it.
export function learn(raw, now) {
  const t = clean(raw).replace(/[.!]+$/, '').replace(/^(hey |hi |ok |okay |well |so |bao,? |by the way,? |btw,? |oh,? |also,? |actually,? )+/, ''), kept = part => { const i = raw.toLowerCase().replace(/[’‘]/g, "'").indexOf(part); return i < 0 ? part : raw.slice(i, i + part.length); };
  if (!t || /\?$/.test(t)) return [];
  let m;
  const told = t.match(/^(?:please )?(?:remember|don't forget|keep in mind)(?: that)?:?\s+(?!to\b|when\b|the time\b)(.{3,})/);
  if (told) { const inside = learn(kept(told[1]), now); return inside.length ? inside : [{ kind: 'fact', value: kept(told[1]), said: cap(kept(told[1])) }]; }
  if ((m = t.match(/^when i say "?(.{2,60}?)"?,? (?:i mean|it means|that means|you should do)\s+"?(.{2,120}?)"?$/))) return [{ kind: 'word', value: m[2].trim(), who: m[1].trim(), said: `“${kept(m[1])}” means “${kept(m[2])}”` }];
  if ((m = t.match(/^(?:you can |please )?(?:call me|my name is|my name's|i'm called|i am called)\s+([\p{L}][\p{L}' -]{0,28})$/u)) && !/\b(back|later|when|a|an|the|if|tomorrow|crazy)\b/.test(m[1])) { const n = kept(m[1]).trim(), name = n === n.toLowerCase() ? cap(n) : n; return [{ kind: 'name', value: name, said: `I call you ${name}` }]; }
  if ((m = t.match(/^my birthday(?:'s| is)?(?: on)?\s+(.+)$/))) { const d = /\d/.test(m[1]) && /[a-z]{3}/.test(m[1]) && when(m[1], now)?.date; return d ? [{ kind: 'birthday', value: d.slice(5), said: 'Your birthday' }] : []; }
  if ((m = t.match(new RegExp(`^(?:my|our) (${WHO})(?:'s name)?(?: is|'s)?(?: called| named)?\\s+([\\p{L}][\\p{L}'-]*(?: [\\p{L}][\\p{L}'-]*)?)$`, 'u')))) {
    const name = kept(m[2]), sure = /\b(called|named)\b|'s name\b/.test(t);
    if (sure || /^\p{Lu}/u.test(name)) return [{ kind: 'person', who: m[1], value: sure && name === name.toLowerCase() ? cap(name) : name, said: `Your ${m[1]} is called ${sure && name === name.toLowerCase() ? cap(name) : name}` }];
    return [];
  }
  const avoid = (x, said) => ({ kind: 'avoid', value: x, said: said || `You don’t eat ${x}` });
  if ((m = t.match(/^i(?:'m| am) (?:a |an )?(vegetarian|veggie|vegan|pescatarian|coeliac|celiac|lactose intolerant|gluten.free|dairy.free)$/))) { const d = DIETS[m[1]]; return [avoid(d, DIET_SAYS[d])]; }
  if ((m = t.match(/^i(?:'m| am) (?:very |really |badly )?(?:allergic|intolerant) to\s+(.{2,80})$/))) return parts(m[1]).map(x => avoid(x, `You’re allergic to ${x}`));
  if ((m = t.match(/^i (?:don't|do not|can't|cannot|never) eat\s+(.{2,80})$/)) && !/\b(today|yesterday|much|enough|anything|yet|breakfast|lunch|dinner|well|at|before|after|because)\b/.test(m[1])) return parts(m[1]).map(x => avoid(x));
  if ((m = t.match(/^my fav(?:ou?rite)?(?: ([\p{L} ]{2,30}?))? (?:is|are)\s+(.{2,80})$/u)) && !VAGUE.test(m[2])) return [{ kind: 'like', value: kept(m[2]), who: m[1] || '', said: `Your favourite${m[1] ? ` ${m[1]}` : ''}: ${kept(m[2])}` }];
  const end = x => !VAGUE.test(x) && !/\b(today|tonight|right now|but|because|myself|so much today)\b/.test(x);
  if ((m = t.match(/^i (?:really |absolutely |just |also |do )*(?:love|like|adore|enjoy)\s+(.{2,80}?)(?: (?:a lot|so much|very much))?$/)) && end(m[1])) return [{ kind: 'like', value: kept(m[1]), said: `You like ${kept(m[1])}` }];
  if ((m = t.match(/^i (?:really |absolutely |just |also )*(?:hate|dislike|don't like|do not like|can't stand)\s+(.{2,80}?)(?: (?:at all|so much))?$/)) && end(m[1])) return [{ kind: 'dislike', value: kept(m[1]), said: `You don’t like ${kept(m[1])}` }];
  return [];
}
// Questions and requests about what he knows: { do, text }, or null.
export function recall(raw) {
  const t = clean(raw).replace(/[.!?]+$/, '');
  let m;
  if (/^(what|tell me what) (do )?you (know|remember|learned|learnt)( about me)?$|^what have you (learned|learnt|remembered)( about me)?$|^do you (know|remember) me$|^what do you have on me$/.test(t)) return { do: 'know' };
  if (/^(forget|erase|delete) (everything|all of it|all you know|it all)( about me| you know( about me)?)?$/.test(t)) return { do: 'forgetall' };
  if ((m = t.match(/^(?:forget|don't remember|stop remembering)(?: that| about| what i said about)?\s+(?!it\b|that\b)(.{2,})$/))) return { do: 'forget', text: m[1].replace(/^(i like|i love|i hate|my|i)\s+/, '') };
  if (/^(get to know me|ask me about me|ask about me|learn about me|let's get to know each other)$/.test(t)) return { do: 'meet' };
  if (/^what(?:'s| is) my name$|^who am i$|^do you know my name$/.test(t)) return { do: 'name' };
  if (/^(when(?:'s| is)|do you know|how long (?:until|till)|how many days (?:until|till)) my birthday$/.test(t)) return { do: 'birthday' };
  if (/^what (?:don't|can't|do i not|should i not) i? ?eat$/.test(t)) return { do: 'list', kind: 'avoid' };
  if (/^what do i (like|love|enjoy)$/.test(t)) return { do: 'list', kind: 'like' };
  if (/^what do i (hate|dislike|not like)$|^what don't i like$/.test(t)) return { do: 'list', kind: 'dislike' };
  if ((m = t.match(new RegExp(`^(?:what(?:'s| is) my (${WHO})(?:'s name| called)|who(?:'s| is) my (${WHO}))$`)))) return { do: 'who', text: m[1] || m[2] };
  if ((m = raw.trim().replace(/\?$/, '').match(/^who(?:['’]s| is) (\p{Lu}[\p{L}'-]*)$/iu)) && !/^(you|there|this|that|it|bao)$/i.test(m[1])) return { do: 'person', text: m[1] };
  return null;
}
// Your own words, swapped for what they mean. Whole messages only, so a taught word can't change the middle of a sentence.
export function swap(raw, taught) { const t = clean(raw).replace(/[.!?]+$/, ''), hit = taught.find(w => clean(w.who).replace(/[.!?]+$/, '') === t); return hit ? hit.value : raw; }
