import { link, lstat, readdir, rename, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname } from 'node:path'
import { randomBytes } from 'node:crypto'

import { ErrorCodes } from './ErrorCodes.mjs'


class SafeFile {
    static async replace( { path, content } ) {
        const { exists, regular } = await SafeFile.#inspect( { path } )
        if( exists === false ) {
            const { errors } = await SafeFile.create( { path, content } )
            return { 'backup': null, errors }
        }
        if( regular === false ) {
            return { 'backup': null, 'errors': [ SafeFile.#message( { 'code': 'SFE-001', 'context': { path } } ) ] }
        }
        const { backup, errors: backupErrors } = await SafeFile.#keepBackup( { path } )
        if( backupErrors.length > 0 ) {
            return { 'backup': null, 'errors': backupErrors }
        }
        const tmp = `${ path }.tmp-${ process.pid }-${ randomBytes( 6 ).toString( 'hex' ) }`
        try {
            await writeFile( tmp, content, { 'encoding': 'utf-8', 'flag': 'wx' } )
            await rename( tmp, path )
        } catch( error ) {
            return { backup, 'errors': [ SafeFile.#message( { 'code': 'SFE-004', 'context': { path, 'reason': error.message } } ) ] }
        }
        return { backup, 'errors': [] }
    }


    static async create( { path, content } ) {
        try {
            await writeFile( path, content, { 'encoding': 'utf-8', 'flag': 'wx' } )
        } catch( error ) {
            if( error.code === 'EEXIST' ) {
                return { 'errors': [ SafeFile.#message( { 'code': 'SFE-003', 'context': { path } } ) ] }
            }
            return { 'errors': [ SafeFile.#message( { 'code': 'SFE-004', 'context': { path, 'reason': error.message } } ) ] }
        }
        return { 'errors': [] }
    }


    static async move( { from, to } ) {
        try {
            await link( from, to )
        } catch( error ) {
            if( error.code === 'EEXIST' ) {
                return { 'errors': [ SafeFile.#message( { 'code': 'SFE-003', 'context': { 'path': to } } ) ] }
            }
            return { 'errors': [ SafeFile.#message( { 'code': 'SFE-004', 'context': { 'path': to, 'reason': error.message } } ) ] }
        }
        await unlink( from )
        return { 'errors': [] }
    }


    static async #inspect( { path } ) {
        try {
            const stats = await lstat( path )
            return { 'exists': true, 'regular': stats.isFile() }
        } catch( error ) {
            if( error.code === 'ENOENT' ) {
                return { 'exists': false, 'regular': false }
            }
            throw error
        }
    }


    static async #keepBackup( { path } ) {
        const prefix = `${ basename( path ) }.backup-`
        const names = await readdir( dirname( path ) )
        const highest = names
            .filter( ( name ) => name.startsWith( prefix ) )
            .map( ( name ) => name.slice( prefix.length ).match( /^(\d+)-/ ) )
            .filter( ( match ) => match !== null )
            .map( ( match ) => Number( match[ 1 ] ) )
            .reduce( ( max, number ) => Math.max( max, number ), 0 )
        const stamp = new Date()
            .toISOString()
            .replace( /\.\d{3}Z$/, 'Z' )
            .replaceAll( ':', '-' )
        const backup = `${ path }.backup-${ String( highest + 1 ).padStart( 3, '0' ) }-${ stamp }`
        try {
            await link( path, backup )
        } catch( error ) {
            return { 'backup': null, 'errors': [ SafeFile.#message( { 'code': 'SFE-002', 'context': { path, 'reason': error.code } } ) ] }
        }
        return { backup, 'errors': [] }
    }


    static #message( { code, context } ) {
        const { message } = ErrorCodes
            .formatMessage( { code, context } )
        return `${ code }: ${ message }`
    }
}


export { SafeFile }
