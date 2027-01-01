// Simple meals to start a library with. Salt, pepper, oil and water are taken as given, so they are not in the ingredients.
// [title, kind, minutes, ingredients, steps]
const LIST = [
  ['Egg fried rice', 'main', 15, '2 eggs|200 g rice|spring onion|100 g peas|soy sauce', 'Cook the rice, or use yesterday’s.|Scramble the eggs in a hot pan and set them aside.|Fry the rice and peas until hot all through.|Stir in the egg, onion and a splash of soy sauce.'],
  ['Tomato pasta', 'main', 20, '200 g pasta|1 tin of tomatoes|garlic|cheese', 'Boil the pasta.|Soften the garlic in oil, add the tomatoes and let it bubble for ten minutes.|Toss together and top with cheese.'],
  ['Noodle soup with egg', 'main', 15, '100 g noodles|1 egg|stock cube|spring onion|spinach', 'Simmer the stock and cook the noodles in it.|Boil the egg for seven minutes, then peel it.|Add the spinach for the last minute and top with egg and onion.'],
  ['Chicken stir-fry', 'main', 20, '300 g chicken|pepper|carrot|soy sauce|200 g rice', 'Put the rice on.|Fry the sliced chicken until cooked through.|Add the vegetables for four minutes.|Finish with soy sauce.'],
  ['Chickpea curry', 'main', 30, '1 tin of chickpeas|1 tin of coconut milk|onion|curry paste|200 g rice', 'Soften the onion, then fry the curry paste for a minute.|Add the chickpeas and coconut milk and simmer for fifteen minutes.|Serve with rice.'],
  ['Lentil soup', 'main', 35, '200 g lentils|onion|2 carrots|stock cube|1 tin of tomatoes', 'Soften the chopped onion and carrots.|Add everything else with plenty of water.|Simmer until the lentils are soft.'],
  ['Salmon and potatoes', 'main', 35, '2 salmon fillets|400 g potatoes|broccoli|lemon', 'Roast the potatoes in small pieces for twenty minutes.|Add the salmon to the tray for twelve minutes more.|Steam the broccoli and finish with lemon.'],
  ['Bean chilli', 'main', 35, '1 tin of kidney beans|1 tin of tomatoes|onion|pepper|chilli powder|200 g rice', 'Soften the onion and pepper.|Add the chilli powder, beans and tomatoes and simmer for twenty minutes.|Serve with rice.'],
  ['Beef mince bolognese', 'main', 40, '400 g beef mince|1 tin of tomatoes|onion|garlic|300 g pasta', 'Brown the mince with the onion and garlic.|Add the tomatoes and simmer for twenty-five minutes.|Serve over pasta.'],
  ['Omelette and salad', 'main', 10, '3 eggs|cheese|salad leaves|tomato', 'Beat the eggs and cook them gently in a pan.|Add the cheese and fold.|Eat with the salad.'],
  ['Halloumi wraps', 'main', 15, '4 wraps|halloumi|salad leaves|tomato|yoghurt', 'Fry the sliced halloumi until golden.|Warm the wraps.|Fill with everything and a spoon of yoghurt.'],
  ['Tofu and greens', 'main', 20, 'tofu|pak choi|garlic|soy sauce|200 g rice', 'Put the rice on.|Fry the pressed tofu until crisp.|Add the garlic and greens for three minutes, then soy sauce.'],
  ['Mushroom risotto', 'main', 40, '300 g risotto rice|250 g mushrooms|onion|stock cube|cheese', 'Fry the mushrooms and set them aside.|Soften the onion, stir in the rice, then add hot stock a ladle at a time.|When it’s creamy, stir in the mushrooms and cheese.'],
  ['Baked potato with beans', 'main', 60, '2 potatoes|1 tin of baked beans|cheese', 'Bake the potatoes at 200°C until soft, about an hour.|Warm the beans.|Split, fill and add cheese.'],
  ['Chicken tray bake', 'main', 45, '4 chicken thighs|400 g potatoes|pepper|onion|lemon', 'Put everything in one tray with oil and salt.|Roast at 200°C for forty minutes, until the chicken is cooked through.'],
  ['Tuna pasta', 'main', 15, '200 g pasta|1 tin of tuna|sweetcorn|mayonnaise', 'Boil the pasta.|Stir in the rest. Good hot or cold.'],
  ['Prawn noodles', 'main', 15, '200 g prawns|200 g noodles|garlic|pepper|soy sauce', 'Cook the noodles.|Fry the garlic, pepper and prawns until the prawns are pink.|Toss it all together with soy sauce.'],
  ['Dumplings and cucumber', 'main', 15, '1 pack of dumplings|cucumber|soy sauce|vinegar', 'Steam or fry the dumplings as the packet says.|Smash and salt the cucumber.|Mix soy sauce and vinegar to dip. Bao has left the room.'],
  ['Porridge with banana', 'breakfast', 8, '50 g oats|250 ml milk|banana|honey', 'Simmer the oats in the milk, stirring.|Top with banana and honey.'],
  ['Yoghurt and granola', 'breakfast', 3, 'yoghurt|granola|berries', 'Put it in a bowl. That’s it.'],
  ['Eggs on toast', 'breakfast', 8, '2 eggs|2 slices of bread|butter', 'Cook the eggs how you like them.|Toast, butter, eggs on top.'],
  ['Avocado toast', 'breakfast', 6, 'avocado|2 slices of bread|lemon', 'Mash the avocado with lemon and salt.|Spread it on toast.'],
  ['Hummus and carrots', 'snack', 3, 'hummus|2 carrots', 'Cut the carrots. Dip.'],
  ['Apple and peanut butter', 'snack', 3, 'apple|peanut butter', 'Slice and spread.'],
];
export const STARTERS = LIST.map(([title, kind, minutes, ingredients, steps]) => ({ title, kind, minutes, ingredients: ingredients.replaceAll('|', '\n'), steps: steps.replaceAll('|', '\n') }));
