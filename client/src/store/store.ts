import { configureStore } from "@reduxjs/toolkit";
import authSlice from "./authSlice";
import leaderboardSlice from "./leaderboardSlice";

export const store = configureStore({
  reducer: {
    auth: authSlice,
    leaderboard: leaderboardSlice,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
