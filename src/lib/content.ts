import path from "node:path"
import { parse as parseYaml } from "yaml"
import type { Project } from "../index.js"
import { getFrontMatter } from "./templater.js"
import {
    getFilesInDirectory,
    setPropertyByPath,
    type BimboFile,
} from "./util.ts"

async function parseFileContent(file: BimboFile) {
    switch (file.extension) {
        case ".md":
            const { body, attributes } = await getFrontMatter(file.content)
            const noAttributes = Object.keys(attributes).length === 0
            // return body directly if there are no attributes
            if (noAttributes) return body
            return { body, ...attributes }
        case ".json":
            return JSON.parse(file.content)
        case ".yaml":
            return parseYaml(file.content)
        default:
            return file.content.trim().split(/\r?\n+/) // collapse multiple newlines
    }
}

type Content = string | any[] | Record<string, any>

export async function getProjectContent(project: Project) {
    const content: Record<string, Content> = {}
    const contentFiles = await getFilesInDirectory(project.paths.CONTENT)
    await Promise.all(
        contentFiles.map(async (file) => {
            const contentPath = path.join(file.relativePath, file.basename)
            const data = await parseFileContent(file)
            setPropertyByPath(content, contentPath, data)
        }),
    )
    return content
}
