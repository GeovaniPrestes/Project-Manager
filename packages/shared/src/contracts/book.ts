import type {
    BookData,
    BookAssetData
} from '../types/book.js'

export interface BooksApi {
    getVaultPath: () => Promise<string | null>
    selectVault: () => Promise<string | null>
    scanVault: () => Promise<BookData[]>
    readMarkdown: (relativePath: string) => Promise<string>
    readAsset: (relativePath: string) => Promise<BookAssetData>
    exportPdf: (bookRelativePath: string) => Promise<boolean>
    onVaultChanged: (callback: () => void) => () => void
}
