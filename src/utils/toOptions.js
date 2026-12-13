export default function toOptions(items = [], label = "nome", value = "id") {
  return items.map((item) => ({
    value: item[value],
    label: item[label],
  }));
}
