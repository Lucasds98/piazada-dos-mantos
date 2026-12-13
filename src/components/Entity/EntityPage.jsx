import { Button, Card } from "../Ui";

import EntitySearch from "./EntitySearch";
import EntityTable from "./EntityTable";

import "./entity.css";

export default function EntityPage({
  title,
  subtitle,
  buttonLabel,

  search,
  setSearch,
  searchPlaceholder,

  columns,
  rows,
  loading,

  onCreate,
  onEdit,
  onDelete,
}) {
  return (
    <Card>
      <Card.Content>
        <div className="entity-title">
          <h1>{title}</h1>

          <p>{subtitle}</p>
        </div>

        <div className="entity-toolbar">
          <EntitySearch
            className="entity-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={searchPlaceholder}
          />

          <Button className="entity-create-button" onClick={onCreate}>
            {buttonLabel}
          </Button>
        </div>

        <EntityTable
          columns={columns}
          rows={rows}
          loading={loading}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </Card.Content>
    </Card>
  );
}
