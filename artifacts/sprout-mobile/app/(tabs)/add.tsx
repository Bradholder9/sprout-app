import { router } from "expo-router";
import React, { useEffect } from "react";
import { View } from "react-native";

export default function AddTab() {
  useEffect(() => {
    router.replace("/add-plant");
  }, []);
  return <View />;
}
