const STORAGE_KEY = 'user_habits_v1';

export const loadHabitsFromDevice = () => {
  try {
    const jsonValue = localStorage.getItem(STORAGE_KEY);
    return jsonValue != null ? JSON.parse(jsonValue) : [];
  } catch (e) {
    return [];
  }
};

export const saveHabitsToDevice = (habits) => {
  try {
    const jsonValue = JSON.stringify(habits);
    localStorage.setItem(STORAGE_KEY, jsonValue);
  } catch (e) {}
};