import { dialog, ipcMain } from 'electron'
import { stat } from 'node:fs/promises'

import { BOOKS_IPC_CHANNELS } from '@project-manager/shared'

import {
    getVaultPath,
    setVaultPath,
    scanVault,
    readMarkdown,
    readAsset
} from '../services/BookService.js'

export function registerBooksIpc(): void {
    ipcMain.handle(
        BOOKS_IPC_CHANNELS.GET_VAULT_PATH,
        async () => {
            return getVaultPath()
        }
    )

    ipcMain.handle(
        BOOKS_IPC_CHANNELS.SELECT_VAULT,
        async () => {
            const result = await dialog.showOpenDialog({
                title: 'Selecionar Vault do Obsidian',
                properties: ['openDirectory']
            })

            if (result.canceled || !result.filePaths[0]) {
                return null
            }

            const selectedPath = result.filePaths[0]
            const directory = await stat(selectedPath)

            if (!directory.isDirectory()) {
                throw new Error(
                    'O caminho selecionado não é uma pasta válida.'
                )
            }

            await setVaultPath(selectedPath)

            return selectedPath
        }
    )

    ipcMain.handle(
        BOOKS_IPC_CHANNELS.SCAN_VAULT,
        async () => {
            return scanVault()
        }
    )

    ipcMain.handle(
        BOOKS_IPC_CHANNELS.READ_MARKDOWN,
        async (_event, relativePath: string) => {
            return readMarkdown(relativePath)
        }
    )

    ipcMain.handle(
        BOOKS_IPC_CHANNELS.READ_ASSET,
        async (_event, relativePath: string) => {
            return readAsset(relativePath)
        }
    )
}
