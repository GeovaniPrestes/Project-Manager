import { app } from 'electron'
import { mkdir, readFile, writeFile, readdir, stat, realpath } from 'node:fs/promises'
import { watch, type FSWatcher } from 'node:fs'
import { join, resolve, relative, extname, basename, isAbsolute } from 'node:path'

import type {
    BookData,
    BookNodeData,
    BookCategory,
} from '@project-manager/shared'

const CONFIG_DIRECTORY = 'books'
const CONFIG_FILE = 'config.json'
const ASSET_MIME_TYPES: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.bmp': 'image/bmp',
    '.avif': 'image/avif',
    '.pdf': 'application/pdf',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm'
}

let vaultWatcher: FSWatcher | null = null
let syncTimeout: ReturnType<typeof setTimeout> | null = null
let watchedVaultPath: string | null = null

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
    try {
        const content = await readFile(getConfigPath(), 'utf-8')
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

    await writeFile(
        getConfigPath(),
        JSON.stringify({ vaultPath }, null, 4),
        'utf-8'
    )
}

function classifyBookFile(relativePath: string): BookCategory {
    const normalized = relativePath
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()

    if (
        /capitulos?[-_/ ]*finais/.test(normalized) ||
        /finais[-_/ ]*capitulos?/.test(normalized)
    ) {
        return 'final'
    }

    if (
        /capitulos?[-_/ ]*testes?/.test(normalized) ||
        /testes?[-_/ ]*capitulos?/.test(normalized)
    ) {
        return 'test'
    }

    return 'other'
}

async function countWords(content: string): Promise<number> {
    const text = content
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/`[^`]*`/g, ' ')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
        .replace(/\[[^\]]*\]\([^)]*\)/g, ' ')
        .replace(/[#>*_~|]/g, ' ')
        .trim()

    if (!text) return 0

    return text.split(/\s+/).filter(Boolean).length
}

async function scanDirectory(
    vaultPath: string,
    directoryPath: string
): Promise<BookNodeData[]> {
    const entries = await readdir(directoryPath, {
        withFileTypes: true
    })

    const nodes: BookNodeData[] = []

    for (const entry of entries) {
        if (entry.name === '.obsidian' || entry.name.startsWith('.')) {
            continue
        }

        if (entry.isSymbolicLink()) {
            continue
        }

        const absolutePath = join(directoryPath, entry.name)
        const relativePath = relative(vaultPath, absolutePath)
            .split('\\')
            .join('/')

        if (entry.isDirectory()) {
            const children = await scanDirectory(
                vaultPath,
                absolutePath
            )

            if (children.length > 0) {
                nodes.push({
                    type: 'folder',
                    name: entry.name,
                    relativePath,
                    children
                })
            }

            continue
        }

        if (
            !entry.isFile() ||
            extname(entry.name).toLowerCase() !== '.md'
        ) {
            continue
        }

        const fileStats = await stat(absolutePath)

        if (fileStats.size === 0) {
            continue
        }

        const category = classifyBookFile(relativePath)

        const fileData: BookNodeData = {
            type: 'file',
            name: basename(entry.name, extname(entry.name)),
            relativePath,
            category,
            modifiedAt: fileStats.mtime.toISOString()
        }

        if (category === 'final' || category === 'test') {
            const content = await readFile(absolutePath, 'utf-8')

            Object.assign(fileData, {
                wordCount: await countWords(content)
            })
        }

        nodes.push(fileData)
    }

    return nodes
}

export async function scanVault(): Promise<BookData[]> {
    const vaultPath = await getVaultPath()

    if (!vaultPath) {
        throw new Error('Nenhum Vault do Obsidian foi selecionado.')
    }

    const absoluteVaultPath = resolve(vaultPath)
    const vaultStats = await stat(absoluteVaultPath)

    if (!vaultStats.isDirectory()) {
        throw new Error('O Vault configurado não é uma pasta válida.')
    }

    const entries = await readdir(absoluteVaultPath, {
        withFileTypes: true
    })

    const books: BookData[] = []

    async function addBook(
        directoryPath: string,
        relativePath: string,
        name: string
    ): Promise<void> {
        const children = await scanDirectory(
            absoluteVaultPath,
            directoryPath
        )

        if (children.length > 0) {
            books.push({
                name,
                relativePath,
                children
            })
        }
    }

    for (const entry of entries) {
        if (
            !entry.isDirectory() ||
            entry.name.startsWith('.') ||
            entry.isSymbolicLink()
        ) {
            continue
        }

        const directoryPath = join(absoluteVaultPath, entry.name)

        if (entry.name.trim().toLowerCase() === 'livro') {
            const nestedEntries = await readdir(directoryPath, {
                withFileTypes: true
            })

            for (const nestedEntry of nestedEntries) {
                if (
                    !nestedEntry.isDirectory() ||
                    nestedEntry.name.startsWith('.') ||
                    nestedEntry.isSymbolicLink()
                ) {
                    continue
                }

                await addBook(
                    join(directoryPath, nestedEntry.name),
                    `${entry.name}/${nestedEntry.name}`,
                    nestedEntry.name
                )
            }

            continue
        }

        await addBook(
            directoryPath,
            entry.name,
            entry.name
        )
    }

    return books
}

export async function getFinalChapters(
    bookRelativePath: string
): Promise<{
    bookName: string
    chapters: {
        name: string
        relativePath: string
        content: string
    }[]
}> {
    const books = await scanVault()

    const book = books.find(
        item => item.relativePath === bookRelativePath
    )

    if (!book) {
        throw new Error('Livro não encontrado no Vault.')
    }

    const files: {
        name: string
        relativePath: string
    }[] = []

    function collectFinalFiles(nodes: BookNodeData[]): void {
        for (const node of nodes) {
            if (node.type === 'folder') {
                collectFinalFiles(node.children)
                continue
            }

            if (node.category === 'final') {
                files.push({
                    name: node.name,
                    relativePath: node.relativePath
                })
            }
        }
    }

    collectFinalFiles(book.children)

    files.sort((a, b) =>
        a.relativePath.localeCompare(
            b.relativePath,
            'pt-BR',
            { numeric: true, sensitivity: 'base' }
        )
    )

    if (files.length === 0) {
        throw new Error(
            'Este livro não possui capítulos classificados como Final.'
        )
    }

    const chapters = await Promise.all(
        files.map(async file => ({
            ...file,
            content: await readMarkdown(file.relativePath)
        }))
    )

    return {
        bookName: book.name,
        chapters
    }
}

export async function readMarkdown(
    relativePath: string
): Promise<string> {
    const vaultPath = await getVaultPath()

    if (!vaultPath) {
        throw new Error('Nenhum Vault do Obsidian foi selecionado.')
    }

    if (
        typeof relativePath !== 'string' ||
        !relativePath.trim()
    ) {
        throw new Error('Caminho do arquivo inválido.')
    }

    const absoluteVaultPath = await realpath(resolve(vaultPath))
    const absoluteFilePath = resolve(
        absoluteVaultPath,
        relativePath
    )

    const resolvedRelativePath = relative(
        absoluteVaultPath,
        absoluteFilePath
    )

    if (
        isAbsolute(relativePath) ||
        resolvedRelativePath === '..' ||
        resolvedRelativePath.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`)
    ) {
        throw new Error('Acesso fora do Vault não permitido.')
    }

    if (extname(absoluteFilePath).toLowerCase() !== '.md') {
        throw new Error('Somente arquivos Markdown podem ser lidos.')
    }

    const realFilePath = await realpath(absoluteFilePath)
    const realRelativePath = relative(
        absoluteVaultPath,
        realFilePath
    )

    if (
        realRelativePath === '..' ||
        realRelativePath.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`) ||
        isAbsolute(realRelativePath)
    ) {
        throw new Error('Acesso fora do Vault não permitido.')
    }

    const fileStats = await stat(realFilePath)

    if (!fileStats.isFile()) {
        throw new Error('O caminho informado não é um arquivo.')
    }

    return readFile(realFilePath, 'utf-8')
}

export function stopVaultWatcher(): void {
    if (syncTimeout) {
        clearTimeout(syncTimeout)
        syncTimeout = null
    }

    vaultWatcher?.close()
    vaultWatcher = null
    watchedVaultPath = null
}

export async function startVaultWatcher(
    onChange: () => void
): Promise<void> {
    const vaultPath = await getVaultPath()

    if (!vaultPath) {
        stopVaultWatcher()
        return
    }

    const absoluteVaultPath = await realpath(resolve(vaultPath))
    const vaultStats = await stat(absoluteVaultPath)

    if (!vaultStats.isDirectory()) {
        throw new Error('O Vault configurado não é uma pasta válida.')
    }

    if (watchedVaultPath === absoluteVaultPath && vaultWatcher) {
        return
    }

    stopVaultWatcher()

    watchedVaultPath = absoluteVaultPath

    vaultWatcher = watch(
        absoluteVaultPath,
        { recursive: true },
        (eventType, filename) => {
            if (filename) {
                const normalizedPath = filename
                    .toString()
                    .split('\\')
                    .join('/')

                if (
                    normalizedPath.split('/').some(
                        part => part.startsWith('.')
                    )
                ) {
                    return
                }

                const isMarkdownFile = normalizedPath
                    .toLowerCase()
                    .endsWith('.md')

                if (eventType !== 'rename' && !isMarkdownFile) {
                    return
                }
            }

            if (syncTimeout) {
                clearTimeout(syncTimeout)
            }

            syncTimeout = setTimeout(() => {
                syncTimeout = null
                onChange()
            }, 400)
        }
    )

    vaultWatcher.on('error', () => {
        stopVaultWatcher()
    })
}

export async function readAsset(
    relativePath: string
): Promise<{ mimeType: string; data: string }> {
    const vaultPath = await getVaultPath()

    if (!vaultPath) {
        throw new Error('Nenhum Vault do Obsidian foi selecionado.')
    }

    if (
        typeof relativePath !== 'string' ||
        !relativePath.trim() ||
        isAbsolute(relativePath)
    ) {
        throw new Error('Caminho do anexo inválido.')
    }

    const absoluteVaultPath = await realpath(resolve(vaultPath))
    const absoluteFilePath = resolve(
        absoluteVaultPath,
        relativePath
    )

    const resolvedRelativePath = relative(
        absoluteVaultPath,
        absoluteFilePath
    )

    if (
        resolvedRelativePath === '..' ||
        resolvedRelativePath.startsWith(
            `..${process.platform === 'win32' ? '\\' : '/'}`
        )
    ) {
        throw new Error('Acesso fora do Vault não permitido.')
    }

    const extension = extname(absoluteFilePath).toLowerCase()
    const mimeType = ASSET_MIME_TYPES[extension]

    if (!mimeType) {
        throw new Error('Tipo de anexo não suportado.')
    }

    const realFilePath = await realpath(absoluteFilePath)
    const realRelativePath = relative(
        absoluteVaultPath,
        realFilePath
    )

    if (
        realRelativePath === '..' ||
        realRelativePath.startsWith(
            `..${process.platform === 'win32' ? '\\' : '/'}`
        ) ||
        isAbsolute(realRelativePath)
    ) {
        throw new Error('Acesso fora do Vault não permitido.')
    }

    const fileStats = await stat(realFilePath)

    if (!fileStats.isFile()) {
        throw new Error('O caminho informado não é um arquivo.')
    }

    const content = await readFile(realFilePath)

    return {
        mimeType,
        data: content.toString('base64')
    }
}
