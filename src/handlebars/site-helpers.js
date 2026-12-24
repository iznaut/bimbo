import _ from "lodash"
import moment from "moment"
import * as feather from "feather-icons"

// TODO copy over to user data and load dynamically

export default {
    formatDate: function (date, format) {
        return moment(date).utc().format(format)
    },
    getIcon: function (name, options) {
        const icon = feather.icons[name] || feather.icons.x // fallback to x
        icon.attrs = { ...icon.attrs, ...options.hash }
        return icon.toSvg()
    },
    useFirstValid: function () {
        // TODO get rid of this
        const valid = _.filter(arguments, (arg) => {
            return _.isString(arg)
        })

        return valid[0]
    },
    isCollectionSortAscending: function (name, key, options) {
        // TODO shouldn't have hardcoded ".rules" here
        const SORTS = _.find(
            options.data.root._project_meta.rules, // options.data.root == all page data
            (v) => v.name == name,
        ).sort

        const ORDER = _.find(SORTS, (v) => v.key == key).order

        return ORDER == "ascending"
    },
    toJSON: function (value) {
        return JSON.stringify(value, null, 2)
    },
    list: function (collection, { hash, data }) {
        let output
        if (typeof collection === "string") {
            output = data.root._collections[collection]
        }
        if (!output) throw Error(`there is no collection named "${collection}"`)
        if (!Array.isArray(output)) {
            output = Object.values(output)
        }
        for (const [key, value] of Object.entries(hash)) {
            // skip reserved keys
            if (["sort", "order", "limit", "group"].includes(key)) continue
            output = output.filter((item) => {
                if (!item[key]) return !value // include items without key if value is false
                if (Array.isArray(item[key])) return item[key].includes(value)
                else return item[key] === value
            })
        }
        if (hash.sort) {
            output.sort((a, b) => {
                return hash.order === "descending"
                    ? b[hash.sort] - a[hash.sort]
                    : a[hash.sort] - b[hash.sort]
            })
        }
        if (hash.group) {
            const groups = {}
            for (const item of output) {
                let groupValue = item[hash.group]
                if (groupValue === undefined) continue
                const groupItems = Array.isArray(groupValue)
                    ? groupValue
                    : [groupValue]
                for (const groupItem of groupItems) {
                    if (!groups[groupItem]) groups[groupItem] = []
                    groups[groupItem].push(item)
                }
            }
            output = groups
        }
        if (hash.limit) {
            if (hash.group) {
                for (const [key, group] of Object.entries(output)) {
                    output[key] = group.slice(0, hash.limit)
                }
            } else {
                output = output.slice(0, hash.limit)
            }
        }

        return output
    },
}
