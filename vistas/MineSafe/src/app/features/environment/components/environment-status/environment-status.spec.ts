import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EnvironmentStatus } from './environment-status';

describe('EnvironmentStatus', () => {
  let component: EnvironmentStatus;
  let fixture: ComponentFixture<EnvironmentStatus>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EnvironmentStatus],
    }).compileComponents();

    fixture = TestBed.createComponent(EnvironmentStatus);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
