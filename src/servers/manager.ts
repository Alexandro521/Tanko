import { Axios } from "axios"
import { getUserAgent, makeDir } from "../utils.ts"
import {  GLOBAL_STORAGE, PROVIDERS_DIR } from "../const.ts"
import { UNITS } from "../types/enum.ts"
import fs from 'fs/promises'
import path from "path"
import { SqliteDB } from "../database/sqlite/sqlite.ts"
import { Notify } from "../functions/notify.ts"
import { compare } from "semver"

export interface ProviderRegistry {
  name: string
  version: string
  providers: Provider[]
}

export interface Provider {
  name: string
  version: string
  languages: string[]
  status: string
  need_browser: boolean
  site: string
  path: string
  author: ProviderAuthor
}

export interface ProviderAuthor {
  name: string
  github: string
}
const db = await SqliteDB.getInstance()
export class providerManager {
    private storageKey = 8;
    private axios!: Axios
    constructor(){
        this.axios = new Axios({
            baseURL: 'https://raw.githubusercontent.com/Alexandro521/Tanko-providers/refs/heads/master/',
            headers: {
                'Host': 'raw.githubusercontent.com',
                'User-Agent': getUserAgent(),
                'Accept': '*/*',
                'Accept-Language': 'es-ES,es;q=0.9,en-US;q=0.8,en;q=0.7',
                'Accept-Encoding': 'gzip, deflate, br, zstd',
                'Origin': 'https://github.com',
                'Connection': 'keep-alive',
                'Referer': 'https://github.com/',
            }
        })
    }
    getInstalled() {
      return db.getProviders() || []
    }
    async getRegistry(force?: boolean): Promise<ProviderRegistry> {
        const cache = <ProviderRegistry | undefined > GLOBAL_STORAGE.get(this.storageKey)
        if(cache && !force ) return cache
        const res = await this.axios.get('/registry.json')
        const object = <ProviderRegistry> JSON.parse(res.data)
        GLOBAL_STORAGE.add(this.storageKey, object, 1, UNITS.MINUTE_MILISECONDS * 0)
        return object
    }
    async downloadProvider(props: Provider){
        Notify.pushMessage(JSON.stringify(props || {}))
        const buffer = await this.axios.get(props.path)
        const filepath = path.join(PROVIDERS_DIR, props.name + '.js')
        const wr = fs.writeFile(filepath, buffer.data, {mode: 0o700})
        db.setProvider({
            module_path: filepath,
            name: props.name,
            need_browser: props.need_browser,
            version: props.version
        })
        await wr
    }
    async updateProvider(prov: Provider) {
      const regist = await this.getRegistry()
      const providerTarget = regist.providers.find(e => e.name === prov.name)
      if (providerTarget) {
        const cmp = compare(providerTarget.version, prov.version)
        switch (cmp) {
          case 0:
            Notify.pushMessage('You already have the latest version of this provider installed.')
          break
          default:
            try {
              await this.downloadProvider(prov)  
            } catch (e) {
              if(e instanceof Error)
                Notify.pushMessage('Error while attempting to update the provider; please try again. \n'+e.message, '', 'error')
            }
          break
        }
      } else {
        Notify.pushMessage('The provider does not exist in the registry; it was likely removed.')
      }
    }
    async getAvalibleUpdate() {
      const localRegist = db.getProviders()
      if(localRegist){
          const regist = await this.getRegistry()
          const versionMap = new Map<string, string>(localRegist.map(e => [e.name, e.version]))
          regist.providers.forEach(e =>{
              if(versionMap.has(e.name)){
                  const installedVersion = versionMap.get(e.name)!
                  const cmp = compare(installedVersion, e.version)
                  if(cmp === 0){
                      versionMap.delete(e.name)
                  }
              }else versionMap.delete(e.name)
          })
        return versionMap
      }
    }
    async versionLens(){
        try{
            const localRegist = db.getProviders()
            if(localRegist){
                const regist = await this.getRegistry()
                const versionMap = Object.fromEntries(regist.providers.map(e => [e.name, e.version]))
                localRegist.forEach(e =>{
                    if(versionMap[e.name]){
                        const registVersion = versionMap[e.name]
                        const cmp = compare(registVersion, e.version)
                        if(cmp < 0){
                            Notify.pushMessage(`Provider ${e.name} has a version regression available: ${registVersion}`,'Provider Manager', 'message')
                        }else if(cmp > 0){
                            Notify.pushMessage(`Provider ${e.name} has a new version available: ${e.version} -> ${registVersion}`,'Provider Manager', 'message')
                        }
                    }
                })
            }
        }catch(e){
            Notify.pushMessage('Error while attempting to verify provider versions', 'Provider Manager', 'message')
        }

    }
    removeProvider(name: string){
        db.deleteProvider(name)
        fs.rm(path.join(PROVIDERS_DIR, name + '.js'), {force: true})
    }
}