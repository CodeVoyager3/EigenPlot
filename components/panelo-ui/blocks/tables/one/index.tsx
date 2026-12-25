'use client'

import { TaskTable } from './task-table'

/* -------------------------------------------------------------------------- */
/*  tables/one preview: the task table edge to edge like a page, on Overview,  */
/*  which groups and pages each project; List and Table are a tab away.       */
/* -------------------------------------------------------------------------- */

export { TaskTable } from './task-table'
export type { Filters, GroupBy, Row, Sort, SortKey, TaskTableProps, View } from './task-table'
export type { Label, Person, Priority, Project, Status, Task } from './data'

export default function TaskTablePage() {
    return (
        <div className="h-svh bg-card font-sans text-foreground">
            <TaskTable shortcuts />
        </div>
    )
}
