import { useEffect, useState } from 'react'
import {
    BookOpen,
    Folder,
    FileText,
    RefreshCw,
    HardDrive,
    AlertCircle,
    ChevronDown,
    ChevronRight
} from 'lucide-react'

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

function Books() {
    const [vaultPath, setVaultPath] = useState<string | null>(null)
    const [books, setBooks] = useState<BookData[]>([])
    const [selectedFile, setSelectedFile] = useState<string | null>(null)
    const [loading, setLoading] = useState(true)
    const [scanning, setScanning] = useState(false)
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

    const totalBooks = books.length

    if (loading) {
        return (
            <div className="books-loading">
                Carregando biblioteca...
            </div>
        )
    }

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
                <div className="books-library">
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
                                        onSelectFile={setSelectedFile}
                                        selectedFile={selectedFile}
                                    />
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

export default Books
