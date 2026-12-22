import fs from "node:fs/promises"
import path from "node:path"
import { parse as parseYaml } from "yaml"
import type { Project } from "../index.js"
import { getFrontMatter } from "./templater.js"
import { setPropertyByPath } from "./util.ts"

async function parseFile(file: string) {
    const fileContent = await fs.readFile(file, "utf-8")
    const fileExtension = path.extname(file)
    switch (fileExtension) {
        case ".md":
            const frontMatter = await getFrontMatter(fileContent)
            return {
                body: frontMatter.body,
                attributes: frontMatter.attributes,
            }
        case ".json":
            return JSON.parse(fileContent)
        case ".yaml":
            return parseYaml(fileContent)
        default:
            return fileContent.trim().split(/\r?\n+/) // collapse multiple newlines
    }
}

type Content = string | Record<string, any>

export async function getProjectContent(project: Project) {
    const contentDirEntries = await fs.readdir(project.paths.CONTENT, {
        recursive: true,
        withFileTypes: true,
    })
    const content: Record<string, Content> = {}

    await Promise.all(
        contentDirEntries.map(async (dirEntry) => {
            if (dirEntry.isDirectory()) return
            const fullPath = path.join(dirEntry.parentPath, dirEntry.name)
            const relativePath = path.relative(
                project.paths.CONTENT,
                dirEntry.parentPath,
            )
            const contentName = path.basename(
                dirEntry.name,
                path.extname(dirEntry.name),
            )
            const contentPath = path.join(relativePath, contentName)
            const data = await parseFile(fullPath)
            setPropertyByPath(content, contentPath, data)
        }),
    )
    return content
}
