import quotesData from '../data/quotes.json';

export function processHabitsAndGetQuote(habits) {
  const currentHour = new Date().getHours();
  let updatedHabits = [...habits];
  let hasFailedHabit = false;
  let hasActionableHabits = false;

  updatedHabits = updatedHabits.map((habit) => {
    let status = habit.status || 'pending'; 

    if (status === 'pending') {
      if (habit.timeWindow === 'morning' && currentHour >= 12) {
        status = 'failed';
      }
    }

    if (status === 'failed') hasFailedHabit = true;
    if (status === 'pending') hasActionableHabits = true;

    return { ...habit, status };
  });

  let quoteCategory = 'active_pending';
  const allCompleted = updatedHabits.every(h => h.status === 'completed');

  if (allCompleted) {
    quoteCategory = 'all_completed';
  } else if (hasActionableHabits) {
    quoteCategory = hasFailedHabit ? 'gave_up_early' : 'active_pending';
  } else {
    quoteCategory = 'missed_expired';
  }

  const quotes = quotesData[quoteCategory];
  const selectedQuote = quotes[Math.floor(Math.random() * quotes.length)];

  return { updatedHabits, quote: selectedQuote };
}