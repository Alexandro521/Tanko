import { Axios } from "axios"
import { createPathIfNotExists, getUserAgent } from "../utils.ts"
import {  GLOBAL_STORAGE, PROVIDERS_DIR } from "../const.ts"
import { UNITS } from "../types/enum.ts"
import fs from 'fs/promises'
import path from "path"
import { Notify } from "./notify.ts"
import { compare } from "semver"
import { type SqliteDB } from "../database/sqlite/sqlite.ts"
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
export class providerManager {
  static instance: providerManager
  private storageKey = 8;
  private axios!: Axios
  private db!: SqliteDB
  private constructor(dbInstance: SqliteDB){
        this.db = dbInstance;
        const branch = process.env.DEV === '1' ? 'development' : 'master'
        this.axios = new Axios({
            baseURL: `https://raw.githubusercontent.com/Alexandro521/Tanko-providers/refs/heads/${branch}/`,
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
    static async getInstance(){
      if(!this.instance){
        const {SqliteDB} = await import("../database/sqlite/sqlite.ts")
        const db = await SqliteDB.getInstance()
        this.instance = new providerManager(db)
      }
      return this.instance
    }
    getInstalled() {
      return this.db.getProviders() || []
    }
    async getRegistry(force?: boolean): Promise<ProviderRegistry | undefined> {
      try{
        const cache = <ProviderRegistry | undefined > GLOBAL_STORAGE.get(this.storageKey)
        if(cache && !force ) return cache
        const res = await this.axios.get('/registry.json', {timeout: 5000})
        const object = <ProviderRegistry> JSON.parse(res.data)
        GLOBAL_STORAGE.add(this.storageKey, object, 1, UNITS.MINUTE_MILISECONDS * 0)
        return object
      }catch(e){
        if(e instanceof Error){
          Notify.pushError(e)
        }
      }
    }
    async downloadProvider(props: Provider){
        const buffer = await this.axios.get(props.path)
        await createPathIfNotExists(PROVIDERS_DIR)
        const filepath = path.join(PROVIDERS_DIR, props.name + '.mjs')
        const wr = fs.writeFile(filepath, buffer.data, {mode: 0o700})
        this.db.setProvider({
            module_path: filepath,
            name: props.name,
            need_browser: props.need_browser,
            version: props.version
        })
        await wr
    }
    async updateProvider(prov: Provider) {
      const regist = await this.getRegistry()
      if(!regist) {
         Notify.pushMessage('Error while attempting to update the provider; please try again', '', 'error')
        return
      }
      const providerTarget = regist.providers.find(e => e.name === prov.name)
      if (providerTarget) {
        const cmp = compare(providerTarget.version, prov.version)
        switch (cmp) {
          case 0:
            Notify.pushMessage('You already have the latest version of this provider installed.')
          break
          default:
            try {
              await this.downloadProvider(providerTarget)  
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
    const localRegist = this.db.getProviders()
    if (localRegist) {
      const regist = await this.getRegistry()
      if (regist) {
        const versionMap = new Map<string, string>(localRegist.map(e => [e.name, e.version]))
        regist.providers.forEach(e => {
          if (versionMap.has(e.name)) {
            const installedVersion = versionMap.get(e.name)!
            const cmp = compare(installedVersion, e.version)
            if (cmp === 0) {
              versionMap.delete(e.name)
            } else {
              versionMap.set(e.name, e.version)
            }
          } else versionMap.delete(e.name)
        })
        return versionMap
      }
    }
  }
    async versionLens(){
        try{
            const localRegist = this.db.getProviders()
            const regist = await this.getRegistry()
            if(localRegist && regist){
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
        this.db.deleteProvider(name)
        fs.rm(path.join(PROVIDERS_DIR, name + '.js'), {force: true})
    }
}