import { registerProjectsIpc } from '../../modules/projects/ipc/projects.ipc.js'
import { registerTasksIpc } from '../../modules/tasks/ipc/tasks.ipc.js'
import { registerTimerIpc } from '../../modules/timer/ipc/timer.ipc.js'
import { registerBooksIpc } from '../../modules/books/ipc/books.ipc.js'

export function registerIpcHandlers(): void {
    registerProjectsIpc()
    registerTasksIpc()
    registerTimerIpc()
    registerBooksIpc()
}
