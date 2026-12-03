import { app } from 'electron'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const CONFIG_DIRECTORY = 'books'
const CONFIG_FILE = 'config.json'

interface BooksConfig {
    vaultPath: string | null
}

function getConfigPath(): string {
    return join(
        app.getPath('userData'),
        CONFIG_DIRECTORY,
        CONFIG_FILE
    )
}

async function readConfig(): Promise<BooksConfig> {
    const configPath = getConfigPath()

    try {
        const content = await readFile(configPath, 'utf-8')
        const config = JSON.parse(content) as BooksConfig

        return {
            vaultPath:
                typeof config.vaultPath === 'string'
                    ? config.vaultPath
                    : null
        }
    } catch {
        return { vaultPath: null }
    }
}

export async function getVaultPath(): Promise<string | null> {
    const config = await readConfig()

    return config.vaultPath
}

export async function setVaultPath(
    vaultPath: string
): Promise<void> {
    const directory = join(
        app.getPath('userData'),
        CONFIG_DIRECTORY
    )

    await mkdir(directory, { recursive: true })

    const config: BooksConfig = { vaultPath }

    await writeFile(
        getConfigPath(),
        JSON.stringify(config, null, 4),
        'utf-8'
    )
}
