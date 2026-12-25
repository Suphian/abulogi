import { clsx } from "clsx";
import Link from "next/link";
import { useId } from "react";
import type { DataTableProps, ListProps, ListRowProps } from "./types";

export function List({ className, children }: ListProps) {
  return <ul role="list" className={clsx("ui-list", className)}>{children}</ul>;
}

export function ListRow({
  title, leading, trailing, detail, href, onClick, selected, className,
}: ListRowProps) {
  const id = useId();
  const select: ListRowProps["onClick"] = onClick && (event => {
    event.currentTarget.focus({ preventScroll: true });
    onClick(event);
  });
  const action = {
    className: "ui-row-action",
    "aria-labelledby": id,
    "aria-describedby": detail != null ? `${id}-detail` : undefined,
    onClick: select,
  };
  return (
    <li className={clsx("ui-list-row", className)} data-selected={selected}>
      {leading != null && <div>{leading}</div>}
      <div className="min-w-0 flex-1">
        {href ? (
          <Link {...action} href={href} aria-current={selected || undefined} />
        ) : onClick && (
          <button {...action} type="button" aria-pressed={selected} />
        )}
        <div id={id} className="ui-strong">{title}</div>
        {detail != null && <div id={`${id}-detail`} className="ui-row-detail">{detail}</div>}
      </div>
      {trailing != null && <div className="ui-row-trailing">{trailing}</div>}
    </li>
  );
}

export function DataTable<T>({
  columns, rows, rowKey, rowHref, onRowClick, label, empty,
}: DataTableProps<T>) {
  const id = useId();
  if (rows.length === 0) return <>{empty}</>;
  const primary = columns.find((column) => column.primary) ?? columns[0];

  return (
    <div className="ui-table-wrap">
      {/* Explicit roles preserve the table in the accessibility tree when CSS stacks the rows. */}
      <table role="table" aria-label={label} className="ui-table">
        <thead role="rowgroup">
          <tr role="row">
            {columns.map(({ key, header, align }) => (
              <th scope="col" role="columnheader" key={key} data-align={align}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row, index) => {
            const name = `${id}-row-${index}`;
            const href = rowHref?.(row);
            const action = {
              "aria-labelledby": name,
              className: "ui-row-action",
              onClick: onRowClick ? () => onRowClick(row) : undefined,
            };
            return (
              <tr role="row" key={rowKey(row)}>
                {columns.map((column) => {
                  const main = column === primary;
                  const Cell = main ? "th" : "td";
                  return (
                    <Cell
                      key={column.key}
                      scope={main ? "row" : undefined}
                      role={main ? "rowheader" : "cell"}
                      data-align={column.align}
                    >
                      {main && (href ? (
                        <Link {...action} href={href} />
                      ) : onRowClick && (
                        <button type="button" {...action} />
                      ))}
                      {!main && <span className="ui-cell-label" aria-hidden="true">{column.header}</span>}
                      <div id={main ? name : undefined}>{column.cell(row)}</div>
                    </Cell>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
