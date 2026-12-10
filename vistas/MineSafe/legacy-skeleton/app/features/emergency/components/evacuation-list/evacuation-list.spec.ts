import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EvacuationList } from './evacuation-list';

describe('EvacuationList', () => {
  let component: EvacuationList;
  let fixture: ComponentFixture<EvacuationList>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EvacuationList],
    }).compileComponents();

    fixture = TestBed.createComponent(EvacuationList);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
