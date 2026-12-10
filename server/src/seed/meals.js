const V = ['vegan', 'vegetarian', 'eggetarian'];
const VEG = ['vegetarian', 'eggetarian'];
const J = [...V, 'jain'];

// A starter list. A qualified dietitian should review it before real use.
const row = (mealTime, name, why, diets, allergens, ingredients, goals) => ({ mealTime, name, why, diets, allergens, ingredients, goals });
export const meals = [
  row('breakfast', 'Banana and peanut butter toast', 'Quick carbohydrate with some protein, easy to eat an hour before you go.', V, ['gluten', 'peanuts'], ['bread', 'banana', 'peanut butter'], ['endurance', 'speed']),
  row('breakfast', 'Vegetable poha', 'Light on the stomach and mostly carbohydrate, which suits a morning run.', V, ['peanuts'], ['flattened rice', 'onion', 'peas', 'peanuts', 'lemon'], ['endurance', 'stay_active']),
  row('breakfast', 'Idli with sambar', 'Steamed, low in fat, and the lentils add protein.', V, [], ['rice', 'urad dal', 'toor dal', 'onion', 'drumstick'], ['endurance', 'speed', 'stay_active']),
  row('breakfast', 'Moong dal chilla', 'Lentil pancakes with plenty of protein.', J, [], ['moong dal', 'coriander', 'tomato', 'cumin'], ['strength', 'stay_active']),
  row('breakfast', 'Masala omelette with roti', 'Protein for repair, with roti for energy.', ['eggetarian'], ['egg', 'gluten'], ['eggs', 'onion', 'tomato', 'wheat roti'], ['strength']),
  row('breakfast', 'Sabudana khichdi without potato', 'Fast energy before a long outing.', J, ['peanuts'], ['sago', 'peanuts', 'lemon', 'cumin'], ['endurance']),
  row('breakfast', 'Oats with fruit and seeds', 'Slow-release energy that keeps you full through the morning.', J, ['gluten'], ['oats', 'apple', 'pumpkin seeds'], ['endurance', 'stay_active']),
  row('lunch', 'Dal, rice and seasonal vegetables', 'Carbohydrate, protein and fibre on one plate.', V, [], ['toor dal', 'rice', 'beans', 'carrot', 'onion'], ['endurance', 'stay_active', 'speed']),
  row('lunch', 'Rajma chawal', 'Beans and rice together give you complete protein.', V, [], ['kidney beans', 'rice', 'onion', 'tomato'], ['strength', 'endurance']),
  row('lunch', 'Curd rice with pomegranate', 'Cool and gentle after a hot session.', [...VEG, 'jain'], ['milk'], ['rice', 'curd', 'pomegranate', 'curry leaves'], ['stay_active', 'endurance']),
  row('lunch', 'Grilled chicken with roti and salad', 'Lean protein after a hard session.', [], ['gluten'], ['chicken', 'wheat roti', 'cucumber', 'tomato'], ['strength', 'speed']),
  row('lunch', 'Gujarati kadhi with khichdi', 'Soft, warm and easy to digest on a rest day.', [...VEG, 'jain'], ['milk'], ['curd', 'gram flour', 'rice', 'moong dal'], ['stay_active']),
  row('lunch', 'Chole with jeera rice', 'Chickpeas bring protein and iron.', V, [], ['chickpeas', 'rice', 'onion', 'tomato', 'cumin'], ['strength', 'endurance']),
  row('dinner', 'Vegetable khichdi', 'Comforting, and refills energy without feeling heavy.', J, [], ['rice', 'moong dal', 'peas', 'tomato', 'turmeric'], ['endurance', 'stay_active']),
  row('dinner', 'Paneer bhurji with roti', 'Slow-digesting protein for overnight repair.', VEG, ['milk', 'gluten'], ['paneer', 'onion', 'tomato', 'wheat roti'], ['strength']),
  row('dinner', 'Fish curry with rice', 'Protein and healthy fats after a long day.', [], ['fish'], ['fish', 'rice', 'coconut', 'tomato'], ['strength', 'endurance']),
  row('dinner', 'Tofu and vegetable stir-fry', 'Plant protein with plenty of vegetables.', V, ['soy'], ['tofu', 'capsicum', 'beans', 'rice', 'garlic'], ['strength', 'speed']),
  row('dinner', 'Mixed dal with bajra roti', 'Lentils and millet, filling and rich in fibre.', J, [], ['moong dal', 'toor dal', 'pearl millet', 'tomato'], ['stay_active', 'strength']),
  row('snack', 'Roasted chana', 'Protein and fibre that travel well.', J, [], ['roasted chickpeas', 'salt'], ['strength', 'stay_active']),
  row('snack', 'Banana with dates', 'Fast fuel within an hour of a session.', J, [], ['banana', 'dates'], ['endurance', 'speed']),
  row('snack', 'Chaas with roasted cumin', 'Replaces fluid and salt after sweating.', [...VEG, 'jain'], ['milk'], ['curd', 'water', 'cumin', 'salt'], ['endurance', 'stay_active']),
  row('snack', 'Sprouts bhel', 'Crunchy, with protein and fresh vegetables.', V, [], ['moong sprouts', 'puffed rice', 'onion', 'tomato', 'lemon'], ['stay_active', 'strength']),
  row('snack', 'Boiled eggs with pepper', 'Simple protein after training.', ['eggetarian'], ['egg'], ['eggs', 'black pepper'], ['strength', 'speed']),
];
