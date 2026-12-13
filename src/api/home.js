import http from "./http";

export async function getHome() {
  const { data } = await http.get("/home");

  return data;
}
