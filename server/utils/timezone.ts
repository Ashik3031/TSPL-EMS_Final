export const IST_TIMEZONE = "Asia/Kolkata";

export const getISTDate = (): Date => {
  return new Date(new Date().toLocaleString("en-US", { timeZone: IST_TIMEZONE }));
};

export const getISTMidnight = (): Date => {
  const now = getISTDate();
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  return midnight;
};

export const isNewDayIST = (lastUpdate: Date): boolean => {
  const now = getISTDate();
  const last = new Date(lastUpdate.toLocaleString("en-US", { timeZone: IST_TIMEZONE }));
  
  return now.getDate() !== last.getDate() || 
         now.getMonth() !== last.getMonth() || 
         now.getFullYear() !== last.getFullYear();
};

export const isNewMonthIST = (lastUpdate: Date): boolean => {
  const now = getISTDate();
  const last = new Date(lastUpdate.toLocaleString("en-US", { timeZone: IST_TIMEZONE }));
  
  return now.getMonth() !== last.getMonth() || now.getFullYear() !== last.getFullYear();
};

export const getMonthStartIST = (): Date => {
  const now = getISTDate();
  return new Date(now.getFullYear(), now.getMonth(), 1);
};
