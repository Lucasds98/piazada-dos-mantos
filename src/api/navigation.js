import http from "./http";

export async function getNavigation() {
  const { data } = await http.get("/navigation");
  return data;
}
