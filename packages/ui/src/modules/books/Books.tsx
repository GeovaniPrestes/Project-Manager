import { useCallback, useEffect, useRef, useState } from 'react'
import {
    BookOpen,
    Folder,
    FileText,
    RefreshCw,
    HardDrive,
    AlertCircle,
    ChevronDown,
    ChevronRight,
    ChevronLeft,
    ArrowLeft,
    FileDown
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

interface BookAssetImageProps {
    src?: string
    alt?: string
    sourceFile: string
}

function BookAssetImage({
    src,
    alt,
    sourceFile
}: BookAssetImageProps) {
    const [imageUrl, setImageUrl] = useState<string | null>(null)
    const [failed, setFailed] = useState(false)

    useEffect(() => {
        let active = true

        async function loadImage() {
            setImageUrl(null)
            setFailed(false)

            if (!src) {
                setFailed(true)
                return
            }

            if (/^https?:\/\//i.test(src)) {
                setImageUrl(src)
                return
            }

            let target = src

            if (target.startsWith('obsidian-asset:')) {
                try {
                    target = decodeURIComponent(
                        target.replace('obsidian-asset:', '')
                    )
                } catch {
                    setFailed(true)
                    return
                }
            }

            const candidates = resolveAssetCandidates(
                target,
                sourceFile
            )

            if (candidates.length === 0) {
                setFailed(true)
                return
            }

            for (const relativePath of candidates) {
                try {
                    const asset = await window.booksApi.readAsset(relativePath)

                    if (!active) return

                    setImageUrl(
                        `data:${asset.mimeType};base64,${asset.data}`
                    )
                    return
                } catch {
                    // Tenta o próximo caminho possível.
                }
            }

            if (active) {
                setFailed(true)
            }
        }

        void loadImage()

        return () => {
            active = false
        }
    }, [src, sourceFile])

    if (failed) {
        return (
            <span className="books-asset-error">
                Não foi possível carregar a imagem: {alt || src || 'arquivo'}
            </span>
        )
    }

    if (!imageUrl) {
        return (
            <span className="books-asset-loading">
                Carregando imagem...
            </span>
        )
    }

    return (
        <img
            src={imageUrl}
            alt={alt || ''}
            loading="lazy"
        />
    )
}

function resolveAssetCandidates(
    target: string,
    sourceFile: string
): string[] {
    let decodedTarget: string

    try {
        decodedTarget = decodeURIComponent(target)
    } catch {
        decodedTarget = target
    }

    decodedTarget = decodedTarget
        .replace(/\\/g, '/')
        .split('#')[0]
        .split('?')[0]
        .trim()

    if (!decodedTarget) {
        return []
    }

    const vaultRootPath = decodedTarget.startsWith('/')
    const cleanTarget = decodedTarget.replace(/^\/+/, '')

    const sourceDirectory = sourceFile
        .split('/')
        .slice(0, -1)

    const baseSegments = vaultRootPath
        ? []
        : [...sourceDirectory]

    function normalizePath(
        base: string[],
        targetPath: string
    ): string | null {
        const segments = [...base]

        for (const segment of targetPath.split('/')) {
            if (!segment || segment === '.') {
                continue
            }

            if (segment === '..') {
                if (segments.length === 0) {
                    return null
                }

                segments.pop()
                continue
            }

            segments.push(segment)
        }

        return segments.join('/')
    }

    const candidates: string[] = []

    const relativePath = normalizePath(
        baseSegments,
        cleanTarget
    )

    if (relativePath) {
        candidates.push(relativePath)
    }

    if (!vaultRootPath && !cleanTarget.startsWith('../')) {
        const rootPath = normalizePath([], cleanTarget)

        if (rootPath && !candidates.includes(rootPath)) {
            candidates.push(rootPath)
        }
    }

    return candidates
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
                        className={`books-tree-file ${selectedFile === node.relativePath ? 'selected' : ''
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

function getAllFiles(
    nodes: BookNodeData[]
): Extract<BookNodeData, { type: 'file' }>[] {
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

function getFinalWordCount(nodes: BookNodeData[]): number {
    return nodes.reduce((total, node) => {
        if (node.type === 'file') {
            return total + (
                node.category === 'final'
                    ? node.wordCount ?? 0
                    : 0
            )
        }

        return total + getFinalWordCount(node.children)
    }, 0)
}

function getTestWordCount(nodes: BookNodeData[]): number {
    return nodes.reduce((total, node) => {
        if (node.type === 'file') {
            return total + (
                node.category === 'test'
                    ? node.wordCount ?? 0
                    : 0
            )
        }

        return total + getTestWordCount(node.children)
    }, 0)
}

function normalizeWikiTarget(target: string): string {
    let decodedTarget = target

    try {
        decodedTarget = decodeURIComponent(target)
    } catch {
        // Mantém o caminho original se não for uma codificação válida.
    }

    return decodedTarget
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
    const [exportingBook, setExportingBook] = useState<string | null>(null)
    const [exportError, setExportError] = useState<string | null>(null)

    const readRequestId = useRef(0)

    const loadBooks = useCallback(async () => {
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
    }, [])

    const handleExportPdf = async (book: BookData) => {
        try {
            setExportingBook(book.relativePath)
            setExportError(null)

            const exported = await window.booksApi.exportPdf(
                book.relativePath
            )

            if (exported) {
                window.alert(
                    `PDF do livro "${book.name}" exportado com sucesso!`
                )
            }
        } catch (error) {
            setExportError(
                error instanceof Error
                    ? error.message
                    : 'Não foi possível exportar o PDF.'
            )
        } finally {
            setExportingBook(null)
        }
    }

    async function openFile(relativePath: string) {
        const requestId = ++readRequestId.current

        setSelectedFile(relativePath)
        setReading(true)
        setError(null)
        setMarkdown('')

        try {
            const content = await window.booksApi.readMarkdown(relativePath)

            if (requestId === readRequestId.current) {
                setMarkdown(content)
            }
        } catch (err) {
            if (requestId === readRequestId.current) {
                setError(
                    err instanceof Error
                        ? err.message
                        : 'Não foi possível ler o capítulo.'
                )
            }
        } finally {
            if (requestId === readRequestId.current) {
                setReading(false)
            }
        }
    }

    useEffect(() => {
        const unsubscribe = window.booksApi.onVaultChanged(() => {
            void loadBooks()
        })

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

        return () => {
            unsubscribe()
        }
    }, [loadBooks])

    async function handleSelectVault() {
        setError(null)

        try {
            const path = await window.booksApi.selectVault()

            if (path) {
                readRequestId.current++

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
        },

        img: ({ src, alt }) => (
            <BookAssetImage
                src={src}
                alt={alt}
                sourceFile={selectedFile || ''}
            />
        )
    }

    function prepareMarkdown(content: string): string {
        const withEmbeds = content.replace(
            /!\[\[([^\]]+)\]\]/g,
            (_match, rawTarget: string) => {
                const [target, alias] = rawTarget.split('|')
                const cleanTarget = target.trim()
                const label = (alias || cleanTarget).trim()

                return `![${label}](obsidian-asset:${encodeURIComponent(cleanTarget)})`
            }
        )

        return withEmbeds.replace(
            /\[\[([^\]]+)\]\]/g,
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

    const currentBook = books.find(book =>
        getAllFiles(book.children).some(
            file => file.relativePath === selectedFile
        )
    )

    const currentBookFiles = currentBook
        ? getAllFiles(currentBook.children)
        : []

    const currentFileIndex = currentBookFiles.findIndex(
        file => file.relativePath === selectedFile
    )

    const previousFile = currentFileIndex > 0
        ? currentBookFiles[currentFileIndex - 1]
        : null

    const nextFile = currentFileIndex >= 0 &&
        currentFileIndex < currentBookFiles.length - 1
        ? currentBookFiles[currentFileIndex + 1]
        : null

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
            
            {exportError && (
                <div className="books-export-error">
                    <AlertCircle size={16} />
                    <span>{exportError}</span>
                    <button
                        type="button"
                        onClick={() => setExportError(null)}
                        aria-label="Fechar mensagem"
                    >
                        ×
                    </button>
                </div>
            )}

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

                                            <div className="books-card-word-counts">
                                                <span className="books-word-count-final">
                                                    Final: {getFinalWordCount(book.children).toLocaleString('pt-BR')} palavras
                                                </span>

                                                <span className="books-word-count-test">
                                                    Teste: {getTestWordCount(book.children).toLocaleString('pt-BR')} palavras
                                                </span>
                                            </div>
                                            <button
                                                type="button"
                                                className="books-export-button"
                                                onClick={() => void handleExportPdf(book)}
                                                disabled={exportingBook !== null}
                                            >
                                                <FileDown size={15} />

                                                {exportingBook === book.relativePath
                                                    ? 'Exportando...'
                                                    : 'Exportar PDF'}
                                            </button>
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
                                            readRequestId.current++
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

                                    <div className="books-reader-navigation">
                                        <button
                                            type="button"
                                            disabled={!previousFile || reading}
                                            title="Capítulo anterior"
                                            onClick={() => {
                                                if (previousFile) {
                                                    void openFile(previousFile.relativePath)
                                                }
                                            }}
                                        >
                                            <ChevronLeft size={18} />
                                            Anterior
                                        </button>

                                        <button
                                            type="button"
                                            disabled={!nextFile || reading}
                                            title="Próximo capítulo"
                                            onClick={() => {
                                                if (nextFile) {
                                                    void openFile(nextFile.relativePath)
                                                }
                                            }}
                                        >
                                            Próximo
                                            <ChevronRight size={18} />
                                        </button>
                                    </div>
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
                                                urlTransform={(url) => {
                                                    if (
                                                        url.startsWith('obsidian-asset:') ||
                                                        url.startsWith('obsidian-link:')
                                                    ) {
                                                        return url
                                                    }

                                                    if (
                                                        /^[a-z][a-z0-9+.-]*:/i.test(url) &&
                                                        !/^(https?|mailto|irc|ircs|xmpp):/i.test(url)
                                                    ) {
                                                        return ''
                                                    }

                                                    return url
                                                }}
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
