import { describe, test, expect, beforeAll, afterAll } from '@jest/globals'
import { chmod, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { SafeFile } from '../../src/SafeFile.mjs'


let root

beforeAll( async () => {
    root = await mkdtemp( join( tmpdir(), 'grading-safefile-' ) )
} )

afterAll( async () => {
    await rm( root, { recursive: true, force: true } )
} )


describe( 'SafeFile.replace', () => {
    test( 'creates a missing file without a backup', async () => {
        const dir = await mkdtemp( join( root, 'new-' ) )
        const path = join( dir, 'index.json' )
        const result = await SafeFile.replace( { path, content: 'first' } )
        expect( result.errors ).toEqual( [] )
        expect( result.backup ).toBeNull()
        expect( await readFile( path, 'utf-8' ) ).toBe( 'first' )
        expect( await readdir( dir ) ).toEqual( [ 'index.json' ] )
    } )

    test( 'keeps every previous version as a numbered backup', async () => {
        const dir = await mkdtemp( join( root, 'replace-' ) )
        const path = join( dir, 'index.json' )
        await SafeFile.replace( { path, content: 'v1' } )
        const second = await SafeFile.replace( { path, content: 'v2' } )
        const third = await SafeFile.replace( { path, content: 'v3' } )
        expect( second.errors ).toEqual( [] )
        expect( third.errors ).toEqual( [] )
        expect( second.backup ).toMatch( /index\.json\.backup-001-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z$/ )
        expect( third.backup ).toMatch( /index\.json\.backup-002-/ )
        expect( await readFile( path, 'utf-8' ) ).toBe( 'v3' )
        expect( await readFile( second.backup, 'utf-8' ) ).toBe( 'v1' )
        expect( await readFile( third.backup, 'utf-8' ) ).toBe( 'v2' )
        const entries = await readdir( dir )
        expect( entries.length ).toBe( 3 )
        expect( entries.every( ( name ) => name.includes( '.tmp' ) === false ) ).toBe( true )
    } )

    test( 'SFE-001 — never replaces something that is not a regular file', async () => {
        const dir = await mkdtemp( join( root, 'dir-' ) )
        const path = join( dir, 'index.json' )
        await mkdir( path )
        const result = await SafeFile.replace( { path, content: 'x' } )
        expect( result.errors[ 0 ] ).toMatch( /^SFE-001/ )
        expect( existsSync( path ) ).toBe( true )
    } )

    test( 'SFE-002 — no replace when the backup cannot be made', async () => {
        const dir = await mkdtemp( join( root, 'locked-' ) )
        const path = join( dir, 'index.json' )
        await writeFile( path, 'keep', 'utf-8' )
        await chmod( dir, 0o555 )
        const result = await SafeFile.replace( { path, content: 'new' } )
        await chmod( dir, 0o755 )
        expect( result.errors[ 0 ] ).toMatch( /^SFE-002/ )
        expect( await readFile( path, 'utf-8' ) ).toBe( 'keep' )
        expect( await readdir( dir ) ).toEqual( [ 'index.json' ] )
    } )
} )


describe( 'SafeFile.create', () => {
    test( 'writes a new file', async () => {
        const dir = await mkdtemp( join( root, 'create-' ) )
        const path = join( dir, 'snapshot.mjs' )
        const result = await SafeFile.create( { path, content: 'a' } )
        expect( result.errors ).toEqual( [] )
        expect( await readFile( path, 'utf-8' ) ).toBe( 'a' )
    } )

    test( 'SFE-003 — refuses an existing file and leaves it unchanged', async () => {
        const dir = await mkdtemp( join( root, 'exists-' ) )
        const path = join( dir, 'snapshot.mjs' )
        await writeFile( path, 'old', 'utf-8' )
        const result = await SafeFile.create( { path, content: 'new' } )
        expect( result.errors[ 0 ] ).toBe( `SFE-003: Target already exists, a new file is only created where nothing exists: ${path}` )
        expect( await readFile( path, 'utf-8' ) ).toBe( 'old' )
    } )

    test( 'SFE-004 — reports any other write failure', async () => {
        const path = join( root, 'missing-folder', 'snapshot.mjs' )
        const result = await SafeFile.create( { path, content: 'x' } )
        expect( result.errors[ 0 ] ).toMatch( /^SFE-004/ )
    } )
} )


describe( 'SafeFile.move', () => {
    test( 'moves a file to a free name', async () => {
        const dir = await mkdtemp( join( root, 'move-' ) )
        const from = join( dir, 'test-3.json' )
        const to = join( dir, 'trash-test-3.json' )
        await writeFile( from, 'stale', 'utf-8' )
        const result = await SafeFile.move( { from, to } )
        expect( result.errors ).toEqual( [] )
        expect( existsSync( from ) ).toBe( false )
        expect( await readFile( to, 'utf-8' ) ).toBe( 'stale' )
    } )

    test( 'SFE-003 — never moves onto an existing file', async () => {
        const dir = await mkdtemp( join( root, 'move-exists-' ) )
        const from = join( dir, 'a.json' )
        const to = join( dir, 'b.json' )
        await writeFile( from, 'a', 'utf-8' )
        await writeFile( to, 'b', 'utf-8' )
        const result = await SafeFile.move( { from, to } )
        expect( result.errors[ 0 ] ).toMatch( /^SFE-003/ )
        expect( await readFile( from, 'utf-8' ) ).toBe( 'a' )
        expect( await readFile( to, 'utf-8' ) ).toBe( 'b' )
    } )

    test( 'SFE-004 — reports a missing source', async () => {
        const dir = await mkdtemp( join( root, 'move-missing-' ) )
        const result = await SafeFile.move( { from: join( dir, 'nope.json' ), to: join( dir, 'x.json' ) } )
        expect( result.errors[ 0 ] ).toMatch( /^SFE-004/ )
    } )
} )
