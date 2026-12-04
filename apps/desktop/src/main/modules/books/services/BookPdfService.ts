import { BrowserWindow, dialog } from 'electron'
import { writeFile } from 'node:fs/promises'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { getFinalChapters } from './BookService.js'

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;')
}

function renderMarkdown(content: string): string {
    return renderToStaticMarkup(
        createElement(
            ReactMarkdown,
            {
                remarkPlugins: [remarkGfm]
            },
            content
        )
    )
}

function createDocument(
    bookName: string,
    chapters: {
        name: string
        content: string
    }[]
): string {
    const chapterSections = chapters.map((chapter, index) => {
        const content = renderMarkdown(chapter.content)

        return `
            <section class="chapter">
                <h1>${escapeHtml(chapter.name)}</h1>
                <div class="chapter-content">
                    ${content}
                </div>
            </section>
        `
    }).join('')

    return `
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
            <meta charset="UTF-8">
            <title>${escapeHtml(bookName)}</title>

            <style>
                @page {
                    size: A4;
                    margin: 2.5cm 2cm;
                }

                * {
                    box-sizing: border-box;
                }

                body {
                    font-family: Georgia, "Times New Roman", serif;
                    color: #222;
                    font-size: 12pt;
                    line-height: 1.7;
                }

                h1 {
                    font-size: 22pt;
                    margin: 0 0 28px;
                    line-height: 1.3;
                }

                h2, h3, h4, h5, h6 {
                    line-height: 1.4;
                    margin-top: 1.5em;
                }

                p {
                    margin: 0 0 1em;
                    text-align: justify;
                }

                ul, ol {
                    padding-left: 28px;
                }

                li {
                    margin-bottom: 5px;
                }

                blockquote {
                    margin: 1em 0;
                    padding-left: 16px;
                    border-left: 3px solid #999;
                    color: #555;
                }

                pre {
                    padding: 12px;
                    background: #f2f2f2;
                    border-radius: 5px;
                    white-space: pre-wrap;
                    overflow-wrap: break-word;
                }

                code {
                    font-family: Consolas, monospace;
                    font-size: 0.9em;
                }

                table {
                    width: 100%;
                    border-collapse: collapse;
                    margin: 1em 0;
                }

                th, td {
                    border: 1px solid #aaa;
                    padding: 7px;
                    text-align: left;
                }

                img {
                    max-width: 100%;
                    height: auto;
                }

                a {
                    color: #333;
                    text-decoration: none;
                }

                .chapter {
                    page-break-before: always;
                    break-before: page;
                }

                .chapter:first-child {
                    page-break-before: auto;
                    break-before: auto;
                }

                @media print {
                    body {
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                }
            </style>
        </head>

        <body>
            ${chapterSections}
        </body>
        </html>
    `
}

export async function exportBookPdf(
    bookRelativePath: string
): Promise<boolean> {
    const { bookName, chapters } = await getFinalChapters(
        bookRelativePath
    )

    const result = await dialog.showSaveDialog({
        title: 'Exportar capítulos finais',
        defaultPath: `${bookName}.pdf`,
        buttonLabel: 'Exportar PDF',
        filters: [
            {
                name: 'Documento PDF',
                extensions: ['pdf']
            }
        ]
    })

    if (result.canceled || !result.filePath) {
        return false
    }

    const html = createDocument(bookName, chapters)

    const pdfWindow = new BrowserWindow({
        show: false,
        width: 1200,
        height: 900,
        webPreferences: {
            javascript: false,
            contextIsolation: true,
            nodeIntegration: false
        }
    })

    try {
        await pdfWindow.loadURL(
            `data:text/html;charset=UTF-8,${encodeURIComponent(html)}`
        )

        const pdf = await pdfWindow.webContents.printToPDF({
            pageSize: 'A4',
            printBackground: true,
            margins: {
                top: 0,
                bottom: 0,
                left: 0,
                right: 0
            }
        })

        await writeFile(result.filePath, pdf)

        return true
    } finally {
        if (!pdfWindow.isDestroyed()) {
            pdfWindow.destroy()
        }
    }
}
