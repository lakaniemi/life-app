import { Stack } from "expo-router";

import { HomeScreen } from "@/features/home/home-screen";

const HomeRoute = () => (
  <>
    <Stack.Screen options={{ headerShown: false }} />
    <HomeScreen />
  </>
);

export default HomeRoute;
