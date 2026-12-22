import fs from "node:fs/promises"
import path from "node:path"

import { parse as parseYaml } from "yaml"

import type { Project } from "../index.js"
import config from "../config/index.js"
import {
    getFilesInDirectory,
    getPropertyByPath,
    type BimboFile,
} from "./util.ts"
import type { SiteData } from "./site-generator.ts"
import { getFrontMatter, renderMdToHtml } from "./templater.js"

type Page = (
    | {
          type: ".md"
          template: string
          data: Record<string, any>
      }
    | { type: ".hbs" | ".html" }
) & {
    file: BimboFile
    outputPath: string
}

type Definition = {
    type: "list"
} & (
    | {
          content: string
          template: string
      }
    | {
          pages: string[]
      }
)

export async function processProjectPages(
    project: Project,
    siteData: SiteData,
) {
    const pages: Page[] = []
    const lists: Record<string, any[]> = {}

    const pageFiles = await getFilesInDirectory(project.paths.PAGES)

    await Promise.all(
        pageFiles.map(async (file) => {
            const fileContent = await fs.readFile(file.fullPath, "utf-8")
            if (file.extension === ".yaml") {
                const definition = parseYaml(fileContent) as Definition
                if (!definition.type) {
                    logger.error(
                        `config "${file.filename}" has no type (e.g. "list")`,
                    )
                    return
                }
                if (file.basename in lists) {
                    logger.error(
                        `list "${file.filename}" has multiple definitions`,
                    )
                    return
                }
                if ("content" in definition && "pages" in definition) {
                    logger.error(
                        `list "${file.filename} can't have both "pages" and "content"`,
                    )
                    return
                }
                if ("content" in definition) {
                    const content = getPropertyByPath(
                        siteData._content,
                        definition.content,
                    )
                    const template = path.join(
                        project.paths.TEMPLATES,
                        definition.template,
                    )
                    const listItems: any[] = []
                    for (const [name, data] of Object.entries(content)) {
                        const listItem = {
                            ...data,
                            // TODO detect content type to determine if md rendering is needed
                            body: await renderMdToHtml(data.body),
                            _title: name,
                            _relativeUrl: path.join(
                                file.relativePath,
                                name + config.BUILT_PAGE_EXTENSION,
                            ),
                        }
                        listItems.push(listItem)
                        pages.push({
                            type: ".md",
                            data: listItem,
                            template,
                            file,
                            outputPath: path.join(
                                project.paths.OUTPUT,
                                listItem._relativeUrl,
                            ),
                        })
                    }
                    lists[file.basename] = listItems
                    // TODO sorting, grouping, default page data values, rss
                } else {
                    lists[file.basename] = definition.pages.map(
                        (pageName: string) => {
                            return {
                                _title: pageName,
                                _relativeUrl: path.join(
                                    file.relativePath,
                                    pageName + config.BUILT_PAGE_EXTENSION,
                                ),
                            }
                        },
                    )
                }
            } else if (file.extension === ".md" || file.extension === ".hbs") {
                const outputPath = path.join(
                    project.paths.OUTPUT,
                    file.relativePath,
                    file.basename + config.BUILT_PAGE_EXTENSION,
                )
                if (file.extension === ".md") {
                    const frontMatter = await getFrontMatter(file.content)
                    pages.push({
                        type: ".md",
                        template: path.join(
                            project.paths.TEMPLATES,
                            // TODO fallback to default template in project.yaml
                            frontMatter.attributes.template || "base.hbs",
                        ),
                        outputPath,
                        file,
                        data: {
                            ...frontMatter.attributes,
                            body: await renderMdToHtml(frontMatter.body),
                        },
                    })
                } else {
                    if (/^\[.*\]/.test(file.relativePath)) return
                    pages.push({ type: ".hbs", outputPath, file })
                }
            }
        }),
    )

    return { pages, lists }
}
