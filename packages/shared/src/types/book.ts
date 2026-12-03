export type BookCategory = 'final' | 'test' | 'other'

export interface BookFileData {
    type: 'file'
    name: string
    relativePath: string
    category: BookCategory
    wordCount?: number
    modifiedAt: string
}

export interface BookFolderData {
    type: 'folder'
    name: string
    relativePath: string
    children: BookNodeData[]
}

export type BookNodeData = BookFileData | BookFolderData

export interface BookData {
    name: string
    relativePath: string
    children: BookNodeData[]
}

export interface BookAssetData {
    mimeType: string
    data: string
}
