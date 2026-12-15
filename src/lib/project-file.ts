import { writeFile } from "node:fs/promises"
import { readFileSync } from "node:fs"
import { parse, stringify } from "yaml"
import _ from "lodash"
import strings from "../config/strings.js"

export class ProjectFile {
    path: Readonly<string>

    #data: any = {}
    #writing = false

    // "required" files will throw an error if readFile fails
    constructor(path: string, required = false) {
        this.path = path
        this.read(required)
    }

    get data() {
        return this.#data as Readonly<any>
    }

    private read(throwOnMissing = false) {
        // TODO convert to async. will require adapting bimbo's init and tray
        // TODO watch file for external updates
        // TODO wait if write in progress?
        try {
            const yaml = readFileSync(this.path, "utf-8")
            const fileData = parse(yaml)
            this.#data = fileData
        } catch (e: any) {
            if (e.code === "ENOENT") {
                if (throwOnMissing) throw e
            } else {
                logger.info(`failed to read project file "${this.path}": ${e}`)
            }
        }
    }

    async updateData(newData: any = {}) {
        this.#data = _.merge(this.#data, newData)
        await this.write()
        const updatedKeys = Object.keys(newData)
        logger.info(strings.logMsg.userConfigSaved(this.path, updatedKeys))
    }

    private async write() {
        if (this.#writing) return
        this.#writing = true
        try {
            await writeFile(this.path, stringify(this.#data))
        } catch (e) {
            logger.error(`failed to save project file "${this.path}": ${e}`)
        } finally {
            this.#writing = false
        }
    }
}
