import { useEffect, useState } from 'react'
import {
    BookOpen,
    Folder,
    FileText,
    RefreshCw,
    HardDrive,
    AlertCircle,
    ChevronDown,
    ChevronRight,
    ArrowLeft
} from 'lucide-react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

import type {
    BookData,
    BookNodeData
} from '@project-manager/shared'

import '../../app/styles/books.css'

interface BookTreeProps {
    nodes: BookNodeData[]
    onSelectFile: (relativePath: string) => void
    selectedFile: string | null
}

function BookTree({
    nodes,
    onSelectFile,
    selectedFile
}: BookTreeProps) {
    const [expandedFolders, setExpandedFolders] = useState<string[]>([])

    function toggleFolder(path: string) {
        setExpandedFolders(current =>
            current.includes(path)
                ? current.filter(item => item !== path)
                : [...current, path]
        )
    }

    return (
        <div className="books-tree">
            {nodes.map(node => {
                if (node.type === 'folder') {
                    const expanded = expandedFolders.includes(node.relativePath)

                    return (
                        <div key={node.relativePath}>
                            <button
                                type="button"
                                className="books-tree-folder"
                                onClick={() => toggleFolder(node.relativePath)}
                            >
                                {expanded
                                    ? <ChevronDown size={15} />
                                    : <ChevronRight size={15} />
                                }

                                <Folder size={16} />
                                <span>{node.name}</span>
                            </button>

                            {expanded && (
                                <div className="books-tree-children">
                                    <BookTree
                                        nodes={node.children}
                                        onSelectFile={onSelectFile}
                                        selectedFile={selectedFile}
                                    />
                                </div>
                            )}
                        </div>
                    )
                }

                return (
                    <button
                        key={node.relativePath}
                        type="button"
                        className={`books-tree-file ${
                            selectedFile === node.relativePath ? 'selected' : ''
                        }`}
                        onClick={() => onSelectFile(node.relativePath)}
                    >
                        <FileText size={15} />
                        <span>{node.name}</span>

                        {node.category === 'final' && (
                            <span className="books-file-category final">
                                Final
                            </span>
                        )}

                        {node.category === 'test' && (
                            <span className="books-file-category test">
                                Teste
                            </span>
                        )}
                    </button>
                )
            })}
        </div>
    )
}

function getAllFiles(nodes: BookNodeData[]): Extract<BookNodeData, { type: 'file' }>[] {
    const files: Extract<BookNodeData, { type: 'file' }>[] = []

    for (const node of nodes) {
        if (node.type === 'file') {
            files.push(node)
        } else {
            files.push(...getAllFiles(node.children))
        }
    }

    return files
}

function normalizeWikiTarget(target: string): string {
    return decodeURIComponent(target)
        .replace(/\\/g, '/')
        .replace(/\.md$/i, '')
        .replace(/#.*$/, '')
        .trim()
        .toLowerCase()
}

function Books() {
    const [vaultPath, setVaultPath] = useState<string | null>(null)
    const [books, setBooks] = useState<BookData[]>([])
    const [selectedFile, setSelectedFile] = useState<string | null>(null)
    const [markdown, setMarkdown] = useState('')
    const [loading, setLoading] = useState(true)
    const [scanning, setScanning] = useState(false)
    const [reading, setReading] = useState(false)
    const [error, setError] = useState<string | null>(null)

    async function loadBooks() {
        setScanning(true)
        setError(null)

        try {
            const result = await window.booksApi.scanVault()
            setBooks(result)
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Não foi possível carregar os livros.'
            )
        } finally {
            setScanning(false)
        }
    }

    async function openFile(relativePath: string) {
        setSelectedFile(relativePath)
        setReading(true)
        setError(null)
        setMarkdown('')

        try {
            const content = await window.booksApi.readMarkdown(relativePath)
            setMarkdown(content)
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Não foi possível ler o capítulo.'
            )
        } finally {
            setReading(false)
        }
    }

    useEffect(() => {
        async function initialize() {
            try {
                const path = await window.booksApi.getVaultPath()
                setVaultPath(path)

                if (path) {
                    await loadBooks()
                }
            } catch (err) {
                setError(
                    err instanceof Error
                        ? err.message
                        : 'Não foi possível carregar as configurações.'
                )
            } finally {
                setLoading(false)
            }
        }

        void initialize()
    }, [])

    async function handleSelectVault() {
        setError(null)

        try {
            const path = await window.booksApi.selectVault()

            if (path) {
                setVaultPath(path)
                setSelectedFile(null)
                setMarkdown('')
                await loadBooks()
            }
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Não foi possível selecionar o Vault.'
            )
        }
    }

    function findWikiTarget(target: string): string | null {
        const normalizedTarget = normalizeWikiTarget(target)

        const allFiles = books.flatMap(book =>
            getAllFiles(book.children)
        )

        const exactMatch = allFiles.find(file =>
            normalizeWikiTarget(file.relativePath) === normalizedTarget
        )

        if (exactMatch) {
            return exactMatch.relativePath
        }

        const nameMatch = allFiles.find(file =>
            normalizeWikiTarget(file.name) === normalizedTarget
        )

        return nameMatch?.relativePath ?? null
    }

    const markdownComponents: Components = {
        a: ({ href, children }) => {
            if (href?.startsWith('obsidian-link:')) {
                const target = decodeURIComponent(
                    href.replace('obsidian-link:', '')
                )

                const resolvedPath = findWikiTarget(target)

                return (
                    <button
                        type="button"
                        className="books-wiki-link"
                        disabled={!resolvedPath}
                        onClick={() => {
                            if (resolvedPath) {
                                void openFile(resolvedPath)
                            }
                        }}
                    >
                        {children}
                    </button>
                )
            }

            return (
                <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                >
                    {children}
                </a>
            )
        }
    }

    function prepareMarkdown(content: string): string {
        return content.replace(
            /!?\[\[([^\]]+)\]\]/g,
            (_match, rawTarget: string) => {
                const [target, alias] = rawTarget.split('|')
                const label = (alias || target).trim()

                return `[${label}](obsidian-link:${encodeURIComponent(target.trim())})`
            }
        )
    }

    if (loading) {
        return (
            <div className="books-loading">
                Carregando biblioteca...
            </div>
        )
    }

    const totalBooks = books.length

    return (
        <div className="books-page">
            <div className="books-toolbar">
                <div className="books-vault-info">
                    <HardDrive size={18} />

                    <div>
                        <strong>Vault do Obsidian</strong>
                        <span>
                            {vaultPath || 'Nenhum Vault selecionado'}
                        </span>
                    </div>
                </div>

                <div className="books-toolbar-actions">
                    {vaultPath && (
                        <button
                            type="button"
                            className="books-refresh-button"
                            onClick={() => void loadBooks()}
                            disabled={scanning}
                            title="Atualizar biblioteca"
                        >
                            <RefreshCw
                                size={16}
                                className={scanning ? 'spinning' : ''}
                            />
                        </button>
                    )}

                    <button
                        type="button"
                        className="books-select-button"
                        onClick={() => void handleSelectVault()}
                    >
                        <Folder size={16} />
                        {vaultPath ? 'Alterar Vault' : 'Selecionar Vault'}
                    </button>
                </div>
            </div>

            {error && (
                <div className="books-error">
                    <AlertCircle size={17} />
                    <span>{error}</span>
                </div>
            )}

            {!vaultPath ? (
                <div className="books-empty-state">
                    <div className="books-empty-icon">
                        <BookOpen size={32} />
                    </div>

                    <h2>Nenhum Vault conectado</h2>

                    <p>
                        Selecione a pasta do seu Vault do Obsidian
                        para visualizar seus livros e capítulos.
                    </p>

                    <button
                        type="button"
                        className="books-select-button"
                        onClick={() => void handleSelectVault()}
                    >
                        <Folder size={16} />
                        Selecionar Vault
                    </button>
                </div>
            ) : (
                <div className={`books-workspace ${selectedFile ? 'reading' : ''}`}>
                    <aside className="books-library">
                        <div className="books-library-header">
                            <div>
                                <h2>Minha biblioteca</h2>
                                <span>
                                    {totalBooks} {totalBooks === 1 ? 'livro' : 'livros'}
                                </span>
                            </div>
                        </div>

                        {books.length === 0 ? (
                            <div className="books-empty-library">
                                <BookOpen size={28} />
                                <p>Nenhum livro com arquivos Markdown foi encontrado.</p>
                            </div>
                        ) : (
                            <div className="books-list">
                                {books.map(book => (
                                    <div
                                        key={book.relativePath}
                                        className="books-card"
                                    >
                                        <div className="books-card-header">
                                            <BookOpen size={19} />
                                            <h3>{book.name}</h3>
                                        </div>

                                        <BookTree
                                            nodes={book.children}
                                            onSelectFile={openFile}
                                            selectedFile={selectedFile}
                                        />
                                    </div>
                                ))}
                            </div>
                        )}
                    </aside>

                    <section className="books-reader">
                        {selectedFile ? (
                            <>
                                <div className="books-reader-header">
                                    <button
                                        type="button"
                                        className="books-reader-back"
                                        onClick={() => {
                                            setSelectedFile(null)
                                            setMarkdown('')
                                            setError(null)
                                        }}
                                    >
                                        <ArrowLeft size={16} />
                                        Biblioteca
                                    </button>

                                    <span>
                                        {selectedFile.split('/').pop()?.replace(/\.md$/i, '')}
                                    </span>
                                </div>

                                <div className="books-reader-content">
                                    {reading ? (
                                        <div className="books-loading">
                                            Carregando capítulo...
                                        </div>
                                    ) : (
                                        <article className="books-markdown">
                                            <ReactMarkdown
                                                remarkPlugins={[remarkGfm]}
                                                components={markdownComponents}
                                            >
                                                {prepareMarkdown(markdown)}
                                            </ReactMarkdown>
                                        </article>
                                    )}
                                </div>
                            </>
                        ) : (
                            <div className="books-reader-empty">
                                <BookOpen size={36} />
                                <h2>Selecione um capítulo</h2>
                                <p>
                                    Escolha um arquivo na biblioteca para começar a leitura.
                                </p>
                            </div>
                        )}
                    </section>
                </div>
            )}
        </div>
    )
}

export default Books
