import { describe, test, expect, beforeEach, jest } from '@jest/globals'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'


// Handler factories may depend on the environment manager that core hands them.
// The pretest must therefore never call the factory itself: it builds the handlers
// once through FlowMCP.createHandlers, with main, the route names from main.tools
// and the resources folder of the caller.

const createHandlersMock = jest.fn( () => ( {
    handlerMap: { t: { executeRequest: async ( { struct } ) => ( { struct } ) } },
    resourceHandlerMap: {}
} ) )

const fetchMock = jest.fn( async () => ( { status: true, messages: [], dataAsString: '{"value":1}' } ) )

const { LibraryLoader, SkillValidator, SelectionValidator } = await import( 'flowmcp/v4' )

jest.unstable_mockModule( 'flowmcp', () => {
    return {
        FlowMCP: {
            fetch: fetchMock,
            executeResource: async () => ( { struct: { status: false, messages: [], data: null } } ),
            resolveSharedLists: async () => ( { sharedLists: {} } ),
            createHandlers: createHandlersMock
        },
        LibraryLoader,
        SkillValidator,
        SelectionValidator
    }
} )

const { DataPretest } = await import( '../../src/DataPretest.mjs' )


const createMain = () => ( {
    namespace: 'x',
    requiredServerParams: [],
    tools: {
        t: { tests: [ { _description: 'a' }, { _description: 'b' } ] },
        u: { tests: [] }
    }
} )


describe( 'DataPretest — handler factory with an environment manager', () => {
    let tempRoot

    beforeEach( async () => {
        createHandlersMock.mockClear()
        fetchMock.mockClear()
        tempRoot = await mkdtemp( join( tmpdir(), 'dpt-handlers-' ) )
    } )


    test( 'never calls the factory itself (no trial call)', async () => {
        const handlersFn = jest.fn( () => ( {} ) )
        await DataPretest.run( { namespace: 'x', toolName: 't', main: createMain(), handlersFn, resourcesFolder: '/srv/res', gradingDataDir: tempRoot, requestTimeout: 5000, force: true } )

        expect( handlersFn ).not.toHaveBeenCalled()
        expect( createHandlersMock ).toHaveBeenCalledTimes( 1 )

        await rm( tempRoot, { recursive: true, force: true } )
    } )


    test( 'passes main, the resources folder and the route names from main.tools to core', async () => {
        const main = createMain()
        const handlersFn = () => ( {} )
        await DataPretest.run( { namespace: 'x', toolName: 't', main, handlersFn, resourcesFolder: '/srv/res', gradingDataDir: tempRoot, requestTimeout: 5000, force: true } )

        const [ [ args ] ] = createHandlersMock.mock.calls
        expect( args.main ).toBe( main )
        expect( args.handlersFn ).toBe( handlersFn )
        expect( args.resourcesFolder ).toBe( '/srv/res' )
        expect( args.routeNames ).toEqual( [ 't', 'u' ] )

        await rm( tempRoot, { recursive: true, force: true } )
    } )


    test( 'a coded failure of the factory is reported as DPT-004, never swallowed', async () => {
        createHandlersMock.mockImplementationOnce( () => { throw new Error( 'ENVM-043: resources folder not provided by the loader (absolute path expected)' ) } )
        const out = await DataPretest.run( { namespace: 'x', toolName: 't', main: createMain(), handlersFn: () => ( {} ), gradingDataDir: tempRoot, requestTimeout: 5000, force: true } )

        expect( out.errors.some( ( message ) => message.startsWith( 'DPT-004' ) && message.includes( 'ENVM-043' ) ) ).toBe( true )

        await rm( tempRoot, { recursive: true, force: true } )
    } )


    // Libraries go through the same core gate as `flowmcp call`: a Node built-in outside
    // core's list is refused (SEC020) and never handed to the factory.
    test( 'refuses a forbidden Node built-in in requiredLibraries (SEC020) before the factory runs', async () => {
        const main = { ...createMain(), requiredLibraries: [ 'child_process' ] }
        const out = await DataPretest.run( { namespace: 'x', toolName: 't', main, handlersFn: () => ( {} ), gradingDataDir: tempRoot, requestTimeout: 5000, force: true } )

        expect( out.errors.some( ( message ) => message.startsWith( 'DPT-004' ) && message.includes( 'SEC020' ) ) ).toBe( true )
        expect( createHandlersMock ).not.toHaveBeenCalled()

        await rm( tempRoot, { recursive: true, force: true } )
    } )


    test( 'hands an allowed Node built-in to the factory', async () => {
        const main = { ...createMain(), requiredLibraries: [ 'zlib' ] }
        await DataPretest.run( { namespace: 'x', toolName: 't', main, handlersFn: () => ( {} ), gradingDataDir: tempRoot, requestTimeout: 5000, force: true } )

        const [ [ args ] ] = createHandlersMock.mock.calls
        expect( typeof args.libraries[ 'zlib' ].inflateRaw ).toBe( 'function' )

        await rm( tempRoot, { recursive: true, force: true } )
    } )
} )
