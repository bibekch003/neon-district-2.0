#include "RKTruckPawn.h"
#include "Components/StaticMeshComponent.h"
#include "Components/SpotLightComponent.h"
#include "GameFramework/SpringArmComponent.h"
#include "Camera/CameraComponent.h"
#include "Engine/World.h"
#include "RoadKing.h"

namespace
{
    const float G = 9.81f;
    float SurfaceMu(bool bWet, bool bSnow) { return bSnow ? 0.42f : bWet ? 0.68f : 0.85f; }
}

ARKTruckPawn::ARKTruckPawn()
{
    PrimaryActorTick.bCanEverTick = true;
    ChassisMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Chassis"));
    RootComponent = ChassisMesh;
    CabMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Cab"));
    CabMesh->SetupAttachment(RootComponent);
    TrailerMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Trailer"));
    TrailerMesh->SetupAttachment(RootComponent);
    TrailerMesh->SetVisibility(false);

    HeadlightL = CreateDefaultSubobject<USpotLightComponent>(TEXT("HeadlightL"));
    HeadlightL->SetupAttachment(CabMesh);
    HeadlightL->SetRelativeLocation(FVector(85.f, -60.f, 60.f));
    HeadlightR = CreateDefaultSubobject<USpotLightComponent>(TEXT("HeadlightR"));
    HeadlightR->SetupAttachment(CabMesh);
    HeadlightR->SetRelativeLocation(FVector(85.f, 60.f, 60.f));

    ChaseArm = CreateDefaultSubobject<USpringArmComponent>(TEXT("ChaseArm"));
    ChaseArm->SetupAttachment(RootComponent);
    ChaseArm->TargetArmLength = 1700.f;
    ChaseArm->SetRelativeRotation(FRotator(-12.f, 0.f, 0.f));
    ChaseCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("ChaseCamera"));
    ChaseCamera->SetupAttachment(ChaseArm);

    CockpitCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("CockpitCamera"));
    CockpitCamera->SetupAttachment(CabMesh);
    CockpitCamera->SetRelativeLocation(FVector(60.f, -42.f, 265.f));
    CockpitCamera->SetActive(false);

    Spec.GearCount = 12;
    Spec.GearRatios = {14.2f, 11.2f, 8.8f, 6.9f, 5.4f, 4.3f, 3.4f, 2.7f, 2.1f, 1.65f, 1.3f, 1.0f};
}

void ARKTruckPawn::BeginPlay()
{
    Super::BeginPlay();
    FuelL = Spec.FuelTankL;
}

void ARKTruckPawn::SetSpec(const FRKTruckSpec& NewSpec)
{
    Spec = NewSpec;
    FuelL = FMath::Min(FuelL, Spec.FuelTankL);
}

float ARKTruckPawn::TorqueAt(float Rpm) const
{
    const float Peak = Spec.PeakTorqueNm;
    if (Rpm < 500.f) return Peak * 0.55f;
    if (Rpm < 1100.f) return Peak * (0.55f + 0.45f * ((Rpm - 500.f) / 600.f));
    if (Rpm < 1500.f) return Peak;
    if (Rpm < 2400.f) return Peak * (1.f - 0.45f * ((Rpm - 1500.f) / 900.f));
    return Peak * 0.15f;
}

float ARKTruckPawn::GearRatio() const
{
    if (Gear <= 0 || Spec.GearRatios.Num() == 0) return 0.f;
    return Spec.GearRatios[FMath::Clamp(Gear - 1, 0, Spec.GearRatios.Num() - 1)];
}

void ARKTruckPawn::AttachTrailer(float MassKg, float LengthM, float Fragility)
{
    TrailerMassKg = MassKg;
    TrailerLengthM = LengthM;
    TrailerFragility = Fragility;
    bHasTrailer = true;
    TrailerAngleRad = 0.f;
    TrailerMesh->SetVisibility(true);
}

void ARKTruckPawn::DetachTrailer()
{
    bHasTrailer = false;
    TrailerMassKg = 0.f;
    TrailerAngleRad = 0.f;
    TrailerMesh->SetVisibility(false);
}

void ARKTruckPawn::ApplyDamage(FName Part, float Amount)
{
    if (Part == TEXT("engine")) Condition.Engine = FMath::Max(0.f, Condition.Engine - Amount);
    else if (Part == TEXT("tires")) Condition.Tires = FMath::Max(0.f, Condition.Tires - Amount);
    else if (Part == TEXT("brakes")) Condition.Brakes = FMath::Max(0.f, Condition.Brakes - Amount);
    else if (Part == TEXT("suspension")) Condition.Suspension = FMath::Max(0.f, Condition.Suspension - Amount);
    else Condition.Body = FMath::Max(0.f, Condition.Body - Amount);
}

void ARKTruckPawn::RepairAll()
{
    Condition = FRKTruckCondition();
    CargoDamagePct = 0.f;
    AirPressureBar = 8.5f;
}

void ARKTruckPawn::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    const float Dt = FMath::Min(DeltaSeconds, 0.05f);
    StepPhysics(Dt);
}

void ARKTruckPawn::StepPhysics(float Dt)
{
    const float TotalMass = Spec.MassKg + TrailerMassKg;

    // --- steering ---
    const float SpeedFactor = 1.f - FMath::Min(0.72f, FMath::Abs(SpeedMs) / 55.f);
    const float Target = Input.Steer * Spec.SteerLockRad * SpeedFactor;
    SteerRad = FMath::FInterpConstantTo(SteerRad, Target, Dt, 2.6f);

    // --- gearbox ---
    ShiftTimer = FMath::Max(0.f, ShiftTimer - Dt);
    if (Input.bShiftUp && ShiftTimer <= 0.f && Gear < Spec.GearRatios.Num()) { Gear++; ShiftTimer = 0.45f; }
    if (Input.bShiftDown && ShiftTimer <= 0.f && Gear > 1) { Gear--; ShiftTimer = 0.35f; }

    const float Ratio = GearRatio();
    const float WheelOmega = SpeedMs / Spec.WheelRadiusM;
    float TargetRpm = FMath::Clamp(FMath::Abs(WheelOmega) * FMath::Abs(Ratio) * Spec.FinalDrive * 9.5493f, 600.f, 2500.f);
    if (Transmission == ERKTransmission::Automatic && ShiftTimer <= 0.f)
    {
        if (TargetRpm > 1750.f && Gear < Spec.GearRatios.Num()) { Gear++; ShiftTimer = 0.45f; }
        else if (TargetRpm < 1050.f && Gear > 1) { Gear--; ShiftTimer = 0.35f; }
    }
    EngineRpm = FMath::FInterpTo(EngineRpm, TargetRpm, Dt, 6.f);

    // --- engine force ---
    float EngineForce = 0.f;
    if (bEngineOn && Ratio > 0.f)
    {
        const float Torque = TorqueAt(EngineRpm) * Input.Throttle;
        EngineForce = Torque * Ratio * Spec.FinalDrive * 0.9f / Spec.WheelRadiusM;
        EngineForce *= 0.55f + 0.45f * (Condition.Engine / 100.f);
    }
    const float Mu = SurfaceMu(false, false) * (0.65f + 0.35f * Condition.Tires / 100.f);
    EngineForce = FMath::Clamp(EngineForce, -Mu * TotalMass * G * 0.55f, Mu * TotalMass * G * 0.55f);

    // --- resistances ---
    const float Drag = 0.5f * 1.2f * 0.72f * 9.5f * SpeedMs * FMath::Abs(SpeedMs);
    const float Rolling = 0.0072f * TotalMass * G * FMath::Sign(SpeedMs);
    float BrakeForce = 0.f;
    if (Input.Brake > 0.f || Input.bHandbrake)
    {
        const float B = Input.bHandbrake ? 1.f : Input.Brake;
        BrakeForce = B * TotalMass * G * 0.62f * (0.5f + 0.5f * Condition.Brakes / 100.f);
        AirPressureBar = FMath::Max(0.f, AirPressureBar - B * Dt * 0.55f);
    }
    else AirPressureBar = FMath::Min(8.5f, AirPressureBar + Dt * 0.5f);

    const float Retarder = Input.Retarder * TotalMass * G * 0.12f;
    const float EngineBrake = (Input.Throttle < 0.05f && SpeedMs > 1.f) ? TotalMass * G * 0.035f : 0.f;

    float Accel = (EngineForce - Drag - Rolling - FMath::Sign(SpeedMs) * (BrakeForce + Retarder + EngineBrake)) / TotalMass;
    SpeedMs += Accel * Dt;
    if (FMath::Abs(SpeedMs) < 0.15f && Input.Brake > 0.f) { SpeedMs = 0.f; Accel = 0.f; }

    // --- yaw + position ---
    const float YawRate = SpeedMs * FMath::Tan(SteerRad) / Spec.WheelbaseM;
    FRotator Rot = GetActorRotation();
    Rot.Yaw += FMath::RadiansToDegrees(YawRate * Dt);
    SetActorRotation(Rot);
    const FVector Fwd = GetActorForwardVector();
    SetActorLocation(GetActorLocation() + Fwd * SpeedMs * Dt);

    // --- trailer articulation ---
    if (bHasTrailer)
    {
        const float TrailerYawRate = (-SpeedMs / TrailerLengthM) * FMath::Sin(TrailerAngleRad);
        TrailerAngleRad += (TrailerYawRate - YawRate) * Dt;
        TrailerAngleRad = FMath::Clamp(TrailerAngleRad, -1.35f, 1.35f);
        CargoDamagePct = FMath::Clamp(CargoDamagePct + FMath::Max(0.f, FMath::Abs(Accel / G) - 0.45f) * TrailerFragility * Dt * 22.f, 0.f, 100.f);
    }

    // --- fuel ---
    const float Dist = FMath::Abs(SpeedMs) * Dt;
    OdometerM += Dist;
    FuelL = FMath::Max(0.f, FuelL - (Dist * (Spec.ConsumptionLPer100Km / 100.f) * (0.7f + 0.5f * Input.Throttle + (bHasTrailer ? 0.25f : 0.f))) / 1000.f);

    // --- suspension cosmetics ---
    LastG = Accel / G;
    BobVel += (-LastG * 0.55f - Bob) * Dt * 12.f;
    BobVel *= FMath::Max(0.f, 1.f - Dt * 5.f);
    Bob += BobVel * Dt * 0.6f;
    Pitch = FMath::FInterpTo(Pitch, -LastG * 0.02f, Dt, 4.f);
    Roll = FMath::FInterpTo(Roll, (SpeedMs * YawRate / G) * 0.025f, Dt, 4.f);
    CabMesh->SetRelativeRotation(FRotator(Pitch * 40.f, 0.f, Roll * 40.f));
    CabMesh->SetRelativeLocation(FVector(0.f, 0.f, Bob * 20.f));
}
