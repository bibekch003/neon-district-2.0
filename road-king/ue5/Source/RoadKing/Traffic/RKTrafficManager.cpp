#include "RKTrafficManager.h"
#include "Components/SplineComponent.h"

ARKTrafficManager::ARKTrafficManager()
{
    PrimaryActorTick.bCanEverTick = true;
}

void ARKTrafficManager::SetDensity(float NewDensity)
{
    Density = FMath::Clamp(NewDensity, 0.f, 1.f);
    const int32 ActiveCount = FMath::RoundToInt(MaxVehicles * Density);
    for (int32 i = 0; i < Vehicles.Num(); i++)
    {
        Vehicles[i].bActive = i < ActiveCount;
        if (Vehicles[i].Actor) Vehicles[i].Actor->SetActorHiddenInGame(!Vehicles[i].bActive);
    }
}

void ARKTrafficManager::SpawnVehicles(TArray<USplineComponent*> Routes, int32 Count)
{
    // The full project spawns from a vehicle data table. This skeleton stores the route binding
    // so a Blueprint child can instantiate the meshes and register them here.
    for (int32 i = 0; i < Count && i < MaxVehicles; i++)
    {
        FRKTrafficVehicle V;
        V.Route = Routes.Num() > 0 ? Routes[i % Routes.Num()] : nullptr;
        V.DistanceAlong = FMath::FRandRange(0.f, V.Route ? V.Route->GetSplineLength() : 0.f);
        V.TargetSpeed = FMath::FRandRange(10.f, 25.f);
        Vehicles.Add(V);
    }
}

void ARKTrafficManager::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    for (FRKTrafficVehicle& V : Vehicles)
    {
        if (!V.bActive || !V.Route || !V.Actor) continue;

        // gap to the vehicle ahead on the same route
        float Gap = 1e6f;
        for (const FRKTrafficVehicle& O : Vehicles)
        {
            if (&O == &V || !O.bActive || O.Route != V.Route) continue;
            const float D = O.DistanceAlong - V.DistanceAlong;
            if (D > 0.f && D < Gap) Gap = D;
        }
        float Target = V.TargetSpeed;
        if (Gap < 8.f + V.Speed * 1.5f) Target = FMath::Max(0.f, (Gap - 5.f) * 0.7f);
        V.Speed = FMath::FInterpTo(V.Speed, Target, DeltaSeconds, 1.6f);
        V.DistanceAlong += V.Speed * DeltaSeconds;

        const float L = V.Route->GetSplineLength();
        if (V.DistanceAlong > L) V.DistanceAlong -= L;

        const FVector Pos = V.Route->GetLocationAtDistanceAlongSpline(V.DistanceAlong, ESplineCoordinateSpace::World);
        const FVector Dir = V.Route->GetDirectionAtDistanceAlongSpline(V.DistanceAlong, ESplineCoordinateSpace::World);
        const FVector Right = FVector::CrossProduct(Dir, FVector::UpVector);
        V.Actor->SetActorLocation(Pos + Right * V.LaneOffset);
        V.Actor->SetActorRotation(Dir.Rotation());
    }
}
