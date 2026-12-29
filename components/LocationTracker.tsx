'use client';

import { useEffect, useRef, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { updateLocation } from '@/services/deliveryPersonService';
import { isTransportError } from '@/lib/offlineQueue';
import { addPoint, activeDeliveryId, readTrail, writeTrail } from '@/lib/gpsTrail';
import { loadSnapshot } from '@/lib/offlineSnapshots';
import { offlineFor } from '@/lib/offlineRuntime';
import type { DriverDelivery } from '@/services/deliveryLifecycle';

const LOCATION_UPDATE_INTERVAL_MS = 15_000; // Minimum 15s between updates to avoid spamming

/** Envoie la trace GPS gardée hors ligne, rattachée à la livraison en cours (lue dans la dernière liste connue). */
async function flushTrail(userId: string, deliveryPersonId: string) {
    const trail = readTrail(userId);
    if (!trail.length) return;
    const copy = await loadSnapshot<DriverDelivery[]>(userId, `driver-deliveries:${deliveryPersonId}`);
    const deliveryId = copy ? activeDeliveryId(copy.data) : null;
    if (!deliveryId) return; // pas de livraison en cours : la trace reste, elle expire seule au bout de 24 h
    const o = offlineFor(userId);
    if (await o.queueGps(deliveryId, trail)) {
        writeTrail(userId, []);
        void o.flush();
    }
}

export default function LocationTracker() {
    const { user } = useAuth();
    const watchId = useRef<number | null>(null);
    const lastUpdateTime = useRef<number>(0);
    const retryTimeoutId = useRef<NodeJS.Timeout | null>(null);
    const userIdRef = useRef<string | undefined>(undefined);
    userIdRef.current = user?.id;

    const sendLocation = useCallback(async (latitude: number, longitude: number, deliveryPersonId: string) => {
        const now = Date.now();
        // Throttle: skip if last update was less than 15s ago
        if (now - lastUpdateTime.current < LOCATION_UPDATE_INTERVAL_MS) {
            return;
        }
        lastUpdateTime.current = now;

        const userId = userIdRef.current;
        try {
            await updateLocation(deliveryPersonId, latitude, longitude);
            // Le réseau répond : la trace gardée pendant la coupure part au Core (une opération GPS_UPDATE de la livraison en cours).
            if (userId) await flushTrail(userId, deliveryPersonId);
        } catch (error) {
            if (userId && isTransportError(error)) {
                writeTrail(userId, addPoint(readTrail(userId), { lat: latitude, lng: longitude, atMs: now }));
            } else {
                console.error('Failed to update real-time location:', error);
            }
        }
    }, []);

    useEffect(() => {
        // Only track for delivery persons (LIVREUR)
        if (!user || user.userType !== 'LIVREUR' || !user.deliveryPersonId) {
            if (watchId.current !== null) {
                navigator.geolocation.clearWatch(watchId.current);
                watchId.current = null;
            }
            return;
        }

        const deliveryPersonId = user.deliveryPersonId;

        if (!('geolocation' in navigator)) {
            console.error('Geolocation is not supported by this browser');
            return;
        }

        // First, try to get a single position to confirm geolocation works
        // Use a longer timeout and allow cached positions for the first read
        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const { latitude, longitude } = position.coords;
                console.log(`Initial position acquired: ${latitude}, ${longitude}`);
                await sendLocation(latitude, longitude, deliveryPersonId);
            },
            (error) => {
                console.warn('Initial geolocation attempt failed:', error.message,
                    '- Code:', error.code,
                    '(1=PERMISSION_DENIED, 2=POSITION_UNAVAILABLE, 3=TIMEOUT)');
            },
            {
                enableHighAccuracy: false, // Lower accuracy for faster first fix
                timeout: 15000,           // 15s for initial position
                maximumAge: 60000         // Accept cached position up to 1 minute old
            }
        );

        // Continuous watching. A machine without GPS (desktop, Linux without a location provider) answers
        // POSITION_UNAVAILABLE to a high-accuracy request: fall back once to network accuracy, and if that
        // fails too, stop watching and look again rarely instead of failing in a loop.
        let warned = false;
        const stopWatch = () => {
            if (watchId.current !== null) {
                navigator.geolocation.clearWatch(watchId.current);
                watchId.current = null;
            }
        };
        const scheduleRetry = (delayMs: number) => {
            if (retryTimeoutId.current) clearTimeout(retryTimeoutId.current);
            retryTimeoutId.current = setTimeout(() => startWatch(false), delayMs);
        };
        const startWatch = (highAccuracy: boolean) => {
            stopWatch();
            watchId.current = navigator.geolocation.watchPosition(
                async (position) => {
                    const { latitude, longitude } = position.coords;
                    await sendLocation(latitude, longitude, deliveryPersonId);
                },
                (error) => {
                    if (!warned) {
                        warned = true;
                        console.warn('Geolocation watch error:', error.message,
                            '- Code:', error.code,
                            '(1=PERMISSION_DENIED, 2=POSITION_UNAVAILABLE, 3=TIMEOUT)');
                    }
                    // Permission refused: nothing to retry.
                    if (error.code === error.PERMISSION_DENIED) {
                        stopWatch();
                        return;
                    }
                    if (highAccuracy) {
                        startWatch(false);
                        return;
                    }
                    stopWatch();
                    scheduleRetry(error.code === error.TIMEOUT ? 15_000 : 120_000);
                },
                {
                    enableHighAccuracy: highAccuracy,
                    timeout: highAccuracy ? 30000 : 60000,
                    maximumAge: highAccuracy ? 10000 : 120000,
                }
            );
        };
        startWatch(true);

        return () => {
            if (watchId.current !== null) {
                navigator.geolocation.clearWatch(watchId.current);
                watchId.current = null;
            }
            if (retryTimeoutId.current) {
                clearTimeout(retryTimeoutId.current);
                retryTimeoutId.current = null;
            }
        };
    }, [user, sendLocation]);

    return null; // This component doesn't render anything
}
