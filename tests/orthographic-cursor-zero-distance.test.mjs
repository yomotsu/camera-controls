import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import CameraControls from '../dist/camera-controls.module.js';

// A renderer is not needed to drive the actual wheel listener.
globalThis.DOMRect ??= class DOMRect {
	constructor( x = 0, y = 0, width = 0, height = 0 ) {

		Object.assign( this, { x, y, width, height } );

	}

	get left() { return this.x; }
	get top() { return this.y; }
};

class WheelSurface extends EventTarget {

	style = {};
	ownerDocument = new EventTarget();
	setAttribute() {}
	removeAttribute() {}
	getBoundingClientRect() { return new DOMRect( 0, 0, 800, 600 ); }

}

CameraControls.install( { THREE } );

function fixture( t, position, dollyToCursor ) {

	const camera = new THREE.OrthographicCamera( - 10, 10, 10, - 10, 0.1, 1000 );
	const surface = new WheelSurface();
	const controls = new CameraControls( camera, surface );
	if ( position ) controls.setLookAt( ...position, ...position, false );
	controls.dollyToCursor = dollyToCursor;
	controls.update( 1 / 60 );
	t.after( () => controls.dispose() );
	return { camera, controls, surface };

}

function wheel( surface ) {

	const event = Object.assign( new Event( 'wheel', { cancelable: true } ), {
		deltaX: 0, deltaY: - 120, deltaMode: 0, clientX: 640, clientY: 320, ctrlKey: false,
	} );
	surface.dispatchEvent( event );
	assert.equal( event.defaultPrevented, true );

}

function assertFiniteState( camera, controls ) {

	camera.updateMatrixWorld( true );
	const values = [
		...camera.position.toArray(), ...camera.quaternion.toArray(),
		...camera.matrixWorld.elements, ...camera.projectionMatrix.elements,
		...controls.getTarget( new THREE.Vector3(), false ).toArray(),
		...controls.getTarget( new THREE.Vector3() ).toArray(),
	];
	assert.ok( values.every( Number.isFinite ), 'camera, target and matrices must stay finite' );

}

for ( const [ name, position ] of [ [ 'at the origin', undefined ], [ 'away from the origin', [ 4, 5, 6 ] ] ] ) {

	test( `orthographic cursor zoom uses normal zoom at zero distance ${name}`, ( t ) => {

		const { camera, controls, surface } = fixture( t, position, true );
		const normal = fixture( t, position, false );
		const expected = position ?? [ 0, 0, 0 ];
		assert.equal( controls.distance, 0 );
		wheel( surface );
		wheel( normal.surface );

		for ( let frame = 0; frame < 120; frame ++ ) {

			controls.update( 1 / 60 );
			normal.controls.update( 1 / 60 );
			assertFiniteState( camera, controls );
			assert.equal( camera.zoom, normal.camera.zoom );
			assert.deepEqual( camera.position.toArray(), expected );
			assert.deepEqual( controls.getTarget( new THREE.Vector3() ).toArray(), expected );

		}

		assert.notEqual( camera.zoom, 1 );

	} );

}

test( 'orthographic cursor anchoring resumes with a nonzero look-at distance', ( t ) => {

	const { camera, controls, surface } = fixture( t, undefined, true );
	wheel( surface );
	for ( let frame = 0; frame < 120; frame ++ ) controls.update( 1 / 60 );
	assertFiniteState( camera, controls );

	controls.setLookAt( 0, 0, 5, 0, 0, 0, false );
	controls.update( 1 / 60 );
	camera.updateMatrixWorld( true );
	assert.equal( controls.distance, 5 );

	const cursor = new THREE.Vector3( 640 / 800 * 2 - 1, 1 - 320 / 600 * 2, 0 );
	const anchor = cursor.clone().unproject( camera );
	const zoom = camera.zoom;
	wheel( surface );
	for ( let frame = 0; frame < 120; frame ++ ) controls.update( 1 / 60 );
	assertFiniteState( camera, controls );

	assert.notEqual( camera.zoom, zoom );
	const projected = anchor.project( camera );
	// The smooth zoom already has a small cursor-position error at nonzero distance.
	assert.ok( Math.abs( projected.x - cursor.x ) < 1e-4 );
	assert.ok( Math.abs( projected.y - cursor.y ) < 1e-4 );

} );
